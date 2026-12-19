#include <BRepBndLib.hxx>
#include <BRepCheck_Analyzer.hxx>
#include <BRepGProp.hxx>
#include <Bnd_Box.hxx>
#include <GProp_GProps.hxx>
#include <IFSelect_ReturnStatus.hxx>
#include <Interface_Static.hxx>
#include <STEPControl_Reader.hxx>
#include <STEPControl_StepModelType.hxx>
#include <STEPControl_Writer.hxx>
#include <Standard_Failure.hxx>
#include <TopoDS_Shape.hxx>
#include <BRepPrimAPI_MakeBox.hxx>

#include <cmath>
#include <filesystem>
#include <iomanip>
#include <iostream>
#include <string>

namespace {
constexpr double kExpectedVolumeMm3 = 1000.0;
constexpr double kVolumeTolerance = 1e-5;
constexpr double kBoundsToleranceMm = 1e-5;

double volumeMm3(const TopoDS_Shape& shape) {
    GProp_GProps properties;
    BRepGProp::VolumeProperties(shape, properties);
    return properties.Mass();
}

bool validBounds(const TopoDS_Shape& shape) {
    Bnd_Box bounds;
    BRepBndLib::Add(shape, bounds);
    if (bounds.IsVoid()) return false;
    double xmin, ymin, zmin, xmax, ymax, zmax;
    bounds.Get(xmin, ymin, zmin, xmax, ymax, zmax);
    return std::abs((xmax - xmin) - 10.0) <= kBoundsToleranceMm &&
           std::abs((ymax - ymin) - 20.0) <= kBoundsToleranceMm &&
           std::abs((zmax - zmin) - 5.0) <= kBoundsToleranceMm;
}
}

int main(int argc, char** argv) {
    try {
        // An optional file allows the same checks to verify a worker-exported box.
        if (argc > 2) {
            std::cerr << "Usage: friday_occt_smoke [box.step]\n";
            return 1;
        }
        const std::filesystem::path output = argc == 2
            ? std::filesystem::path(argv[1])
            : std::filesystem::current_path() / "friday_occt_smoke.step";
        if (argc == 1) {
            const TopoDS_Shape source = BRepPrimAPI_MakeBox(10.0, 20.0, 5.0).Shape();

            if (!BRepCheck_Analyzer(source).IsValid()) {
                std::cerr << "FAIL: source B-Rep is invalid\n";
                return 2;
            }

            // Constructing the writer initializes OCCT STEP translation parameters.
            STEPControl_Writer writer;
            if (!Interface_Static::SetCVal("xstep.cascade.unit", "MM") ||
                !Interface_Static::SetCVal("write.step.unit", "MM") ||
                !Interface_Static::SetCVal("write.step.schema", "AP242DIS")) {
                std::cerr << "FAIL: could not configure STEP AP242 millimetre units\n";
                return 3;
            }
            writer.Model(Standard_True);
            if (writer.Transfer(source, STEPControl_AsIs) != IFSelect_RetDone) {
                std::cerr << "FAIL: STEP transfer failed\n";
                return 3;
            }
            if (writer.Write(output.string().c_str()) != IFSelect_RetDone) {
                std::cerr << "FAIL: STEP write failed\n";
                return 4;
            }

        }

        STEPControl_Reader reader;
        if (reader.ReadFile(output.string().c_str()) != IFSelect_RetDone) {
            std::cerr << "FAIL: STEP read failed\n";
            return 5;
        }
        if (reader.TransferRoots() < 1) {
            std::cerr << "FAIL: STEP contained no transferable roots\n";
            return 6;
        }

        const TopoDS_Shape imported = reader.OneShape();
        if (imported.IsNull() || !BRepCheck_Analyzer(imported).IsValid()) {
            std::cerr << "FAIL: imported B-Rep is null or invalid\n";
            return 7;
        }

        const double importedVolume = volumeMm3(imported);
        if (std::abs(importedVolume - kExpectedVolumeMm3) >
            kExpectedVolumeMm3 * kVolumeTolerance) {
            std::cerr << "FAIL: STEP round-trip volume mismatch: " << importedVolume << " mm^3\n";
            return 8;
        }
        if (!validBounds(imported)) {
            std::cerr << "FAIL: STEP round-trip bounding box mismatch\n";
            return 9;
        }

        std::cout << std::fixed << std::setprecision(6)
                  << "status=passed\n"
                  << "kernel=OpenCASCADE\n"
                  << "solid_volume_mm3=" << importedVolume << "\n"
                  << "bounding_box_mm=10x20x5\n"
                  << "step_file=" << output.filename().string() << "\n"
                  << "step_bytes=" << std::filesystem::file_size(output) << "\n";
        return 0;
    } catch (const Standard_Failure& failure) {
        std::cerr << "FAIL: OCCT exception: " << failure.GetMessageString() << "\n";
        return 10;
    } catch (const std::exception& failure) {
        std::cerr << "FAIL: " << failure.what() << "\n";
        return 11;
    }
}
