#!/usr/bin/env sh
# Build the runnable JAR. Requires only a JDK (11+). No Maven, no internet.
set -e
cd "$(dirname "$0")"
rm -rf build
mkdir -p build
# --release 11 so the jar runs on any Java 11 or newer, not just the build JDK.
javac --release 11 -d build AibbExtractor.java
( cd build && jar --create --file ../aibb-extractor.jar --main-class AibbExtractor . )
rm -rf build
echo "Built aibb-extractor.jar"
echo "Run it:  java -jar aibb-extractor.jar        (opens the window)"
echo "Or:      java -jar aibb-extractor.jar --cli --out members.xlsx"
