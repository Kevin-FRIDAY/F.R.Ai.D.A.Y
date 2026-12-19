#include <BRepAlgoAPI_Cut.hxx>
#include <BRepAlgoAPI_Common.hxx>
#include <BRepBuilderAPI_Transform.hxx>
#include <BRepBuilderAPI_MakePolygon.hxx>
#include <BRepBuilderAPI_MakeFace.hxx>
#include <BRepPrimAPI_MakePrism.hxx>
#include <Bnd_Box.hxx>
#include <BRepBndLib.hxx>
#include <BRep_Builder.hxx>
#include <BRepCheck_Analyzer.hxx>
#include <BRepGProp.hxx>
#include <BRepPrimAPI_MakeBox.hxx>
#include <BRepPrimAPI_MakeCylinder.hxx>
#include <GProp_GProps.hxx>
#include <IFSelect_ReturnStatus.hxx>
#include <Interface_Static.hxx>
#include <Message.hxx>
#include <Message_Messenger.hxx>
#include <STEPControl_Writer.hxx>
#include <STEPControl_StepModelType.hxx>
#include <Standard_Failure.hxx>
#include <TopoDS_Compound.hxx>
#include <TopoDS_Shape.hxx>
#include <gp_Ax1.hxx>
#include <gp_Ax2.hxx>
#include <gp_Dir.hxx>
#include <gp_Pnt.hxx>
#include <gp_Trsf.hxx>
#include <gp_Vec.hxx>
#include <nlohmann/json.hpp>
#include <algorithm>
#include <array>
#include <cmath>
#include <iostream>
#include <initializer_list>
#include <regex>
#include <set>
#include <stdexcept>
#include <string>
#include <utility>
#include <vector>

namespace {
using Json = nlohmann::json;
constexpr const char* kProtocol = "friday.cad/1";
constexpr std::size_t kMaxLineBytes = 1024 * 1024;
constexpr double kMaxDimensionMm = 100000.0;
constexpr std::size_t kMaxAssemblyParts = 100;
constexpr std::size_t kMaxJoints = 300;
constexpr double kCollisionVolumeToleranceMm3 = 1e-6;

Json response(const std::string& id, const std::string& status, const std::string& summary) {
    return Json{{"protocol", kProtocol}, {"requestId", id}, {"status", status}, {"summary", summary}};
}

double positiveNumber(const Json& model, const char* key, double maximum = kMaxDimensionMm) {
    if (!model.contains(key) || !model[key].is_number())
        throw std::runtime_error(std::string("Missing numeric model field: ") + key);
    const double value = model[key].get<double>();
    if (!std::isfinite(value) || value <= 0.0 || value > maximum)
        throw std::runtime_error(std::string("Out-of-range model value: ") + key);
    return value;
}

double finiteCoordinate(const Json& value, const std::string& label) {
    if (!value.is_number()) throw std::runtime_error(label + " must contain numbers");
    const double number = value.get<double>();
    if (!std::isfinite(number) || std::abs(number) > kMaxDimensionMm)
        throw std::runtime_error(label + " contains an out-of-range coordinate");
    return number;
}

void allowOnly(const Json& model, const std::initializer_list<const char*>& keys) {
    for (auto it = model.begin(); it != model.end(); ++it) {
        bool allowed = false;
        for (const char* key : keys) if (it.key() == key) { allowed = true; break; }
        if (!allowed) throw std::runtime_error("Unsupported model field: " + it.key());
    }
}


TopoDS_Shape makeHexPrism(double acrossFlats, double height) {
    const double radius = acrossFlats / std::sqrt(3.0);
    BRepBuilderAPI_MakePolygon polygon;
    constexpr double pi = 3.14159265358979323846;
    for (int i = 0; i < 6; ++i) {
        const double angle = (pi / 6.0) + (static_cast<double>(i) * pi / 3.0);
        polygon.Add(gp_Pnt(radius * std::cos(angle), radius * std::sin(angle), 0.0));
    }
    polygon.Close();
    BRepBuilderAPI_MakeFace face(polygon.Wire());
    if (!face.IsDone()) throw std::runtime_error("Hexagonal face creation failed");
    return BRepPrimAPI_MakePrism(face.Face(), gp_Vec(0, 0, height)).Shape();
}

TopoDS_Shape buildShape(const Json& model, Json& dimensions) {
    const std::string shape = model.value("shape", std::string());
    if (shape == "box") {
        allowOnly(model, {"shape", "widthMm", "depthMm", "heightMm"});
        const double w = positiveNumber(model, "widthMm");
        const double d = positiveNumber(model, "depthMm");
        const double h = positiveNumber(model, "heightMm");
        dimensions = {{"widthMm", w}, {"depthMm", d}, {"heightMm", h}};
        return BRepPrimAPI_MakeBox(w, d, h).Shape();
    }
    if (shape == "cylinder") {
        allowOnly(model, {"shape", "radiusMm", "heightMm"});
        const double r = positiveNumber(model, "radiusMm", kMaxDimensionMm / 2.0);
        const double h = positiveNumber(model, "heightMm");
        dimensions = {{"radiusMm", r}, {"heightMm", h}};
        return BRepPrimAPI_MakeCylinder(r, h).Shape();
    }
    if (shape == "plate_with_hole") {
        allowOnly(model, {"shape", "widthMm", "depthMm", "heightMm", "holeRadiusMm"});
        const double w = positiveNumber(model, "widthMm");
        const double d = positiveNumber(model, "depthMm");
        const double h = positiveNumber(model, "heightMm");
        const double r = positiveNumber(model, "holeRadiusMm", std::min(w, d) / 2.0);
        if (r >= std::min(w, d) / 2.0)
            throw std::runtime_error("holeRadiusMm must be smaller than half the smaller plate side");
        const TopoDS_Shape plate = BRepPrimAPI_MakeBox(w, d, h).Shape();
        const gp_Ax2 axis(gp_Pnt(w / 2.0, d / 2.0, -1.0), gp_Dir(0, 0, 1));
        const TopoDS_Shape cutter = BRepPrimAPI_MakeCylinder(axis, r, h + 2.0).Shape();
        BRepAlgoAPI_Cut cut(plate, cutter);
        cut.Build();
        if (!cut.IsDone() || cut.Shape().IsNull())
            throw std::runtime_error("Plate through-hole boolean cut failed");
        dimensions = {{"widthMm", w}, {"depthMm", d}, {"heightMm", h}, {"holeRadiusMm", r}};
        return cut.Shape();
    }

    if (shape == "hex_bolt") {
        allowOnly(model, {"shape", "acrossFlatsMm", "headHeightMm", "shaftDiameterMm", "shaftLengthMm"});
        const double flats = positiveNumber(model, "acrossFlatsMm");
        const double head = positiveNumber(model, "headHeightMm");
        const double shaftD = positiveNumber(model, "shaftDiameterMm");
        const double shaftL = positiveNumber(model, "shaftLengthMm");
        if (shaftD >= flats) throw std::runtime_error("shaftDiameterMm must be smaller than acrossFlatsMm");
        BRep_Builder builder;
        TopoDS_Compound bolt;
        builder.MakeCompound(bolt);
        builder.Add(bolt, makeHexPrism(flats, head));
        const gp_Ax2 axis(gp_Pnt(0, 0, head), gp_Dir(0, 0, 1));
        builder.Add(bolt, BRepPrimAPI_MakeCylinder(axis, shaftD / 2.0, shaftL).Shape());
        dimensions = {{"acrossFlatsMm", flats}, {"headHeightMm", head},
                      {"shaftDiameterMm", shaftD}, {"shaftLengthMm", shaftL},
                      {"threadGeometry", "not_modelled_smooth_shank"}};
        return bolt;
    }
    if (shape == "hex_nut") {
        allowOnly(model, {"shape", "acrossFlatsMm", "heightMm", "boreDiameterMm"});
        const double flats = positiveNumber(model, "acrossFlatsMm");
        const double height = positiveNumber(model, "heightMm");
        const double bore = positiveNumber(model, "boreDiameterMm", flats);
        if (bore >= flats * 0.95) throw std::runtime_error("boreDiameterMm is too large for the nut");
        const TopoDS_Shape blank = makeHexPrism(flats, height);
        const gp_Ax2 axis(gp_Pnt(0, 0, -1), gp_Dir(0, 0, 1));
        BRepAlgoAPI_Cut cut(blank, BRepPrimAPI_MakeCylinder(axis, bore / 2.0, height + 2.0).Shape());
        cut.Build();
        if (!cut.IsDone() || cut.Shape().IsNull()) throw std::runtime_error("Hex nut bore cut failed");
        dimensions = {{"acrossFlatsMm", flats}, {"heightMm", height}, {"boreDiameterMm", bore}};
        return cut.Shape();
    }
    if (shape == "washer") {
        allowOnly(model, {"shape", "outerDiameterMm", "innerDiameterMm", "thicknessMm"});
        const double outer = positiveNumber(model, "outerDiameterMm");
        const double inner = positiveNumber(model, "innerDiameterMm", outer);
        const double thickness = positiveNumber(model, "thicknessMm");
        if (inner >= outer) throw std::runtime_error("innerDiameterMm must be smaller than outerDiameterMm");
        const TopoDS_Shape blank = BRepPrimAPI_MakeCylinder(outer / 2.0, thickness).Shape();
        const gp_Ax2 axis(gp_Pnt(0, 0, -1), gp_Dir(0, 0, 1));
        BRepAlgoAPI_Cut cut(blank, BRepPrimAPI_MakeCylinder(axis, inner / 2.0, thickness + 2.0).Shape());
        cut.Build();
        if (!cut.IsDone() || cut.Shape().IsNull()) throw std::runtime_error("Washer bore cut failed");
        dimensions = {{"outerDiameterMm", outer}, {"innerDiameterMm", inner}, {"thicknessMm", thickness}};
        return cut.Shape();
    }
    throw std::runtime_error("Unsupported shape; use box, cylinder, plate_with_hole, hex_bolt, hex_nut or washer");
}

std::array<double, 3> vector3(const Json& value, const std::string& label) {
    if (!value.is_array() || value.size() != 3)
        throw std::runtime_error(label + " must be a three-number array");
    return {finiteCoordinate(value[0], label), finiteCoordinate(value[1], label),
            finiteCoordinate(value[2], label)};
}

TopoDS_Shape transformPart(const TopoDS_Shape& shape,
                           const std::array<double, 3>& position,
                           const std::array<double, 3>& rotationDeg) {
    constexpr double radians = 3.14159265358979323846 / 180.0;
    gp_Trsf rx, ry, rz, translation;
    rx.SetRotation(gp_Ax1(gp_Pnt(0, 0, 0), gp_Dir(1, 0, 0)), rotationDeg[0] * radians);
    ry.SetRotation(gp_Ax1(gp_Pnt(0, 0, 0), gp_Dir(0, 1, 0)), rotationDeg[1] * radians);
    rz.SetRotation(gp_Ax1(gp_Pnt(0, 0, 0), gp_Dir(0, 0, 1)), rotationDeg[2] * radians);
    translation.SetTranslation(gp_Vec(position[0], position[1], position[2]));
    const gp_Trsf combined = translation * rz * ry * rx;
    return BRepBuilderAPI_Transform(shape, combined, true).Shape();
}


Json validateJoints(const Json& model, const std::set<std::string>& ids) {
    Json result = Json::array();
    if (!model.contains("joints")) return result;
    if (!model["joints"].is_array() || model["joints"].size() > kMaxJoints)
        throw std::runtime_error("assembly.joints must be an array with at most 300 joints");
    std::set<std::string> jointIds;
    for (const Json& joint : model["joints"]) {
        if (!joint.is_object()) throw std::runtime_error("Each joint must be an object");
        allowOnly(joint, {"id", "type", "partA", "partB", "originMm", "axis", "limitsDeg", "limitsMm"});
        const std::string id = joint.value("id", std::string());
        const std::string type = joint.value("type", std::string());
        const std::string a = joint.value("partA", std::string());
        const std::string b = joint.value("partB", std::string());
        if (!std::regex_match(id, std::regex("[A-Za-z0-9._-]{1,64}")) || !jointIds.insert(id).second)
            throw std::runtime_error("Joint IDs must be unique safe identifiers");
        if (!ids.count(a) || !ids.count(b) || a == b)
            throw std::runtime_error("Joint endpoints must reference two different existing parts");
        if (type != "fixed" && type != "revolute" && type != "slider")
            throw std::runtime_error("Joint type must be fixed, revolute or slider");
        if (!joint.contains("originMm") || !joint.contains("axis"))
            throw std::runtime_error("Each joint requires originMm and axis vectors");
        const auto origin = vector3(joint["originMm"], "joint.originMm");
        const auto axis = vector3(joint["axis"], "joint.axis");
        const double axisLength = std::sqrt(axis[0]*axis[0] + axis[1]*axis[1] + axis[2]*axis[2]);
        if (axisLength < 1e-9) throw std::runtime_error("Joint axis must be non-zero");
        Json limits = nullptr;
        if (type == "revolute" && joint.contains("limitsDeg")) {
            if (!joint["limitsDeg"].is_array() || joint["limitsDeg"].size() != 2 ||
                !joint["limitsDeg"][0].is_number() || !joint["limitsDeg"][1].is_number() ||
                !std::isfinite(joint["limitsDeg"][0].get<double>()) ||
                !std::isfinite(joint["limitsDeg"][1].get<double>()) ||
                joint["limitsDeg"][0].get<double>() > joint["limitsDeg"][1].get<double>())
                throw std::runtime_error("revolute limitsDeg must be an ordered finite pair");
            limits = joint["limitsDeg"];
        }
        if (type == "slider" && joint.contains("limitsMm")) {
            if (!joint["limitsMm"].is_array() || joint["limitsMm"].size() != 2 ||
                !joint["limitsMm"][0].is_number() || !joint["limitsMm"][1].is_number() ||
                !std::isfinite(joint["limitsMm"][0].get<double>()) ||
                !std::isfinite(joint["limitsMm"][1].get<double>()) ||
                joint["limitsMm"][0].get<double>() > joint["limitsMm"][1].get<double>())
                throw std::runtime_error("slider limitsMm must be an ordered finite pair");
            limits = joint["limitsMm"];
        }
        if (type == "fixed" && (joint.contains("limitsDeg") || joint.contains("limitsMm")))
            throw std::runtime_error("fixed joints cannot define motion limits");
        if (type == "revolute" && joint.contains("limitsMm"))
            throw std::runtime_error("revolute joints use limitsDeg, not limitsMm");
        if (type == "slider" && joint.contains("limitsDeg"))
            throw std::runtime_error("slider joints use limitsMm, not limitsDeg");
        result.push_back({{"id", id}, {"type", type}, {"partA", a}, {"partB", b},
                          {"originMm", origin}, {"axis", axis}, {"limits", limits},
                          {"status", "connection_metadata_only_not_solved"}});
    }
    return result;
}

struct BuiltModel {
    TopoDS_Shape shape;
    Json validation;
};

BuiltModel buildAssembly(const Json& model) {
    allowOnly(model, {"parts", "joints", "collisionCheck"});
    if (!model.contains("parts") || !model["parts"].is_array() ||
        model["parts"].empty() || model["parts"].size() > kMaxAssemblyParts)
        throw std::runtime_error("assembly.parts must contain between 1 and 100 parts");

    BRep_Builder builder;
    TopoDS_Compound compound;
    builder.MakeCompound(compound);
    std::set<std::string> ids;
    Json parts = Json::array();
    double totalVolume = 0.0;
    std::vector<std::pair<std::string, TopoDS_Shape>> placedParts;
    std::vector<std::pair<std::string, Bnd_Box>> bounds;

    for (const Json& part : model["parts"]) {
        if (!part.is_object()) throw std::runtime_error("Each assembly part must be an object");
        allowOnly(part, {"id", "model", "positionMm", "rotationDeg"});
        const std::string id = part.value("id", std::string());
        if (!std::regex_match(id, std::regex("[A-Za-z0-9._-]{1,64}")) || !ids.insert(id).second)
            throw std::runtime_error("Assembly part IDs must be unique safe identifiers");
        if (!part.contains("model") || !part["model"].is_object() || !part.contains("positionMm"))
            throw std::runtime_error("Each part requires model and positionMm");
        const auto position = vector3(part["positionMm"], "positionMm");
        const auto rotation = part.contains("rotationDeg")
            ? vector3(part["rotationDeg"], "rotationDeg") : std::array<double, 3>{0.0, 0.0, 0.0};

        Json dimensions;
        const TopoDS_Shape raw = buildShape(part["model"], dimensions);
        const TopoDS_Shape placed = transformPart(raw, position, rotation);
        if (placed.IsNull() || !BRepCheck_Analyzer(placed).IsValid())
            throw std::runtime_error("Assembly part failed B-Rep validation: " + id);
        GProp_GProps properties;
        BRepGProp::VolumeProperties(placed, properties);
        const double volume = properties.Mass();
        if (!std::isfinite(volume) || volume <= 0.0)
            throw std::runtime_error("Assembly part has invalid volume: " + id);
        totalVolume += volume;
        builder.Add(compound, placed);
        placedParts.emplace_back(id, placed);
        Bnd_Box partBounds;
        BRepBndLib::Add(placed, partBounds, false);
        bounds.emplace_back(id, partBounds);
        parts.push_back({{"id", id}, {"shape", part["model"].value("shape", std::string())},
                         {"positionMm", position}, {"rotationDeg", rotation},
                         {"volumeMm3", volume}, {"dimensions", dimensions}});
    }

    if (!BRepCheck_Analyzer(compound).IsValid())
        throw std::runtime_error("Assembly compound failed B-Rep validation");
    const Json joints = validateJoints(model, ids);
    Json collisions = Json::array();
    if (model.contains("collisionCheck") && !model["collisionCheck"].is_boolean())
        throw std::runtime_error("collisionCheck must be boolean");
    const bool runCollisionCheck = model.value("collisionCheck", false);
    std::size_t candidatePairs = 0;
    if (runCollisionCheck) {
        for (std::size_t i = 0; i < placedParts.size(); ++i) {
            for (std::size_t j = i + 1; j < placedParts.size(); ++j) {
                if (bounds[i].second.IsOut(bounds[j].second)) continue;
                ++candidatePairs;
                BRepAlgoAPI_Common common(placedParts[i].second, placedParts[j].second);
                common.Build();
                if (!common.IsDone()) throw std::runtime_error("OCCT collision intersection failed");
                if (common.Shape().IsNull()) continue;
                GProp_GProps overlap;
                BRepGProp::VolumeProperties(common.Shape(), overlap);
                const double overlapVolume = overlap.Mass();
                if (std::isfinite(overlapVolume) && overlapVolume > kCollisionVolumeToleranceMm3)
                    collisions.push_back({{"partA", placedParts[i].first}, {"partB", placedParts[j].first},
                                          {"overlapVolumeMm3", overlapVolume},
                                          {"status", "volumetric_overlap_detected"}});
            }
        }
    }
    return {compound, {{"brepValid", true}, {"partCount", parts.size()},
                       {"parts", parts}, {"summedPartVolumeMm3", totalVolume},
                       {"joints", joints}, {"jointCount", joints.size()},
                       {"collisionCheckRequested", runCollisionCheck},
                       {"collisionCandidatePairs", candidatePairs},
                       {"collisionPairs", collisions},
                       {"collisionPairCount", collisions.size()},
                       {"collisionNote", "Only volumetric solid intersections are detected. Touching/contact, clearance, tolerances and functional interference are not certified."},
                       {"volumeNote", "Sum of individual part volumes; overlaps are not subtracted."},
                       {"units", "mm"}}};
}

Json process(const Json& request) {
    allowOnly(request, {"protocol", "requestId", "projectId", "revision", "operation", "units", "model"});
    const std::string id = request.value("requestId", std::string());
    if (!std::regex_match(id, std::regex("[A-Za-z0-9._:-]{1,128}"))) throw std::runtime_error("Invalid requestId");
    const std::string projectId = request.value("projectId", std::string());
    if (!std::regex_match(projectId, std::regex("[A-Za-z0-9._:-]{1,128}")))
        throw std::runtime_error("Invalid projectId");
    if (!request.contains("revision") || !request["revision"].is_number_integer() ||
        request["revision"].get<long long>() < 1)
        throw std::runtime_error("revision must be a positive integer");
    if (request.value("protocol", std::string()) != kProtocol) throw std::runtime_error("Unsupported protocol");
    if (request.value("units", std::string()) != "mm") throw std::runtime_error("Only mm units are supported");
    const std::string operation = request.value("operation", std::string());
    const bool assemblyOperation = operation == "validate_assembly" || operation == "export_assembly_step_ap242";
    if (operation != "validate_shape" && operation != "export_step_ap242" && !assemblyOperation)
        throw std::runtime_error("Operation is not implemented by this worker");
    if (!request.contains("model") || !request["model"].is_object())
        throw std::runtime_error("model must be an object");

    TopoDS_Shape resultShape;
    Json validation;
    if (assemblyOperation) {
        BuiltModel assembly = buildAssembly(request["model"]);
        resultShape = assembly.shape;
        validation = assembly.validation;
    } else {
        Json dimensions;
        resultShape = buildShape(request["model"], dimensions);
        if (resultShape.IsNull() || !BRepCheck_Analyzer(resultShape).IsValid())
            throw std::runtime_error("Generated B-Rep failed validity checks");
        GProp_GProps properties;
        BRepGProp::VolumeProperties(resultShape, properties);
        const double volume = properties.Mass();
        if (!std::isfinite(volume) || volume <= 0.0)
            throw std::runtime_error("Generated solid has invalid volume");
        validation = {{"brepValid", true}, {"volumeMm3", volume},
            {"shape", request["model"].value("shape", std::string())},
            {"units", "mm"}, {"dimensions", dimensions}};
    }

    Json result = response(id, "passed", assemblyOperation
        ? "Valid multi-part B-Rep assembly created" : "Valid parametric B-Rep created");
    result["validation"] = validation;
    if (operation == "export_step_ap242" || operation == "export_assembly_step_ap242") {
        const std::string safeId = std::regex_replace(id, std::regex("[^A-Za-z0-9._-]"), "_");
        const std::string filename = "friday_" + safeId + ".step";
        // Make both source and output units explicit. OCCT's STEP settings are
        // process-global, so the worker is intentionally one request per process.
        // Constructing the writer initializes OCCT STEP translation parameters.
        STEPControl_Writer writer;
        if (!Interface_Static::SetCVal("xstep.cascade.unit", "MM") ||
            !Interface_Static::SetCVal("write.step.unit", "MM") ||
            !Interface_Static::SetCVal("write.step.schema", "AP242DIS"))
            throw std::runtime_error("Could not configure STEP AP242 millimetre units");
        // Recreate the STEP model after changing global translation parameters.
        writer.Model(Standard_True);
        if (writer.Transfer(resultShape, STEPControl_AsIs) != IFSelect_RetDone ||
            writer.Write(filename.c_str()) != IFSelect_RetDone)
            throw std::runtime_error("STEP AP242 export failed");
        result["summary"] = assemblyOperation
            ? "Validated multi-part assembly exported as STEP AP242"
            : "Valid parametric B-Rep exported as STEP AP242";
        result["artifacts"] = Json::array({{{"kind", "step-ap242"},
                                             {"fileName", filename}}});
    }
    return result;
}
}

int main() {
    // OCCT transfer statistics must not share the JSONL response stream.
    Message::DefaultMessenger()->ChangePrinters().Clear();
    std::string line;
    line.reserve(4096);
    char character = 0;
    bool received = false;
    while (std::cin.get(character)) {
        if (character == '\n') break;
        received = true;
        if (line.size() >= kMaxLineBytes) {
            std::cerr << "Request exceeds size limit\n";
            return 3;
        }
        line.push_back(character);
    }
    if (!received && line.empty()) { std::cerr << "No JSONL request received\n"; return 2; }
    std::string requestId;
    try {
        const Json request = Json::parse(line);
        if (request.is_object() && request.contains("requestId") && request["requestId"].is_string())
            requestId = request["requestId"].get<std::string>();
        std::cout << process(request).dump() << std::endl;
        return 0;
    } catch (const Standard_Failure& failure) {
        std::cout << response(requestId, "failed", std::string("OCCT error: ") + failure.GetMessageString()).dump() << std::endl;
        return 0;
    } catch (const std::exception& failure) {
        std::cout << response(requestId, "failed", failure.what()).dump() << std::endl;
        return 0;
    }
}
