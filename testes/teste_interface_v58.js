const fs=require("fs"),assert=require("assert"),path=require("path");
const s=fs.readFileSync(path.join(__dirname,"..","style.css"),"utf8");
assert(s.includes("calc(clamp(285px, 18vw, 345px) + 5vw)"));
assert(s.includes("clamp(181.5px, 11.22vw, 225.5px)"));
assert(s.includes("#arena-screen .maneuver-options {\n  left: clamp(12px, 1vw, 18px) !important;"));
assert(s.includes("font-size: 18.7px !important;"));
console.log("V58: ajustes de zoom e manobra verificados.");
