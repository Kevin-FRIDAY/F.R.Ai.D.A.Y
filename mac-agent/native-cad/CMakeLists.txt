cmake_minimum_required(VERSION 3.20)
project(friday_occt_native VERSION 0.2.0 LANGUAGES CXX)

include(CTest)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

find_package(OpenCASCADE REQUIRED)
find_package(nlohmann_json 3.10 REQUIRED)

add_executable(friday_occt_smoke src/main.cpp)
target_include_directories(friday_occt_smoke PRIVATE ${OpenCASCADE_INCLUDE_DIR})
target_link_libraries(friday_occt_smoke PRIVATE ${OpenCASCADE_LIBRARIES})

add_executable(friday_cad_worker src/worker.cpp)
target_include_directories(friday_cad_worker PRIVATE ${OpenCASCADE_INCLUDE_DIR})
target_link_libraries(friday_cad_worker PRIVATE ${OpenCASCADE_LIBRARIES} nlohmann_json::nlohmann_json)

if(BUILD_TESTING)
  add_test(NAME friday_occt_step_roundtrip COMMAND friday_occt_smoke)
  set_tests_properties(friday_occt_step_roundtrip PROPERTIES
    WORKING_DIRECTORY "${CMAKE_CURRENT_BINARY_DIR}")
endif()

if(APPLE)
  target_compile_options(friday_occt_smoke PRIVATE -Wall -Wextra -Wpedantic)
  target_compile_options(friday_cad_worker PRIVATE -Wall -Wextra -Wpedantic)
endif()
