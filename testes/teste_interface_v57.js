const fs=require("fs"), assert=require("assert"), path=require("path");
const css=fs.readFileSync(path.join(__dirname,"..","style.css"),"utf8");
const js=fs.readFileSync(path.join(__dirname,"..","engine.js"),"utf8");
assert(css.includes("left: clamp(285px, 18vw, 345px) !important;"));
assert(css.includes("width: clamp(82px, 5.6vw, 108px) !important;"));
assert(js.includes("const target = sideCard || boardWrapper;"));
assert(!js.includes("mainLifeMarker"));
console.log("V57: verificações de zoom e marcador Alice aprovadas.");
