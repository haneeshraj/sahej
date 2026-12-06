/*
 * Sahaj After Effects test fixtures (development only, ExtendScript ES3).
 * Loaded by the harness after dist/dev.sahaj.ae/host/sahaj.jsx. Each case builds a fresh
 * composition, selects things the way a user would, calls the real host API through
 * SahajHost.call and returns what After Effects ended up with, as JSON. The assertions live in
 * tests/ae/run.mjs.
 */
var SahajT = (function () {
    function hex4(c) {
        var h = c.charCodeAt(0).toString(16);
        while (h.length < 4) { h = "0" + h; }
        return "\\u" + h;
    }
    function str(s) {
        return '"' + s.replace(/[\\"]/g, function (c) { return "\\" + c; }).replace(/[^\x20-\x7e]/g, hex4) + '"';
    }
    function ser(v) {
        if (v === null || v === undefined) { return "null"; }
        var t = typeof v;
        if (t === "number") { return isFinite(v) ? String(v) : "null"; }
        if (t === "boolean") { return v ? "true" : "false"; }
        if (t === "string") { return str(v); }
        if (v instanceof Array) {
            var a = [];
            for (var i = 0; i < v.length; i++) { a.push(ser(v[i])); }
            return "[" + a.join(",") + "]";
        }
        if (t === "object") {
            var parts = [];
            for (var k in v) { if (v.hasOwnProperty(k) && v[k] !== undefined) { parts.push(str(k) + ":" + ser(v[k])); } }
            return "{" + parts.join(",") + "}";
        }
        return str(String(v));
    }
    function r(x) {
        if (x instanceof Array) {
            var o = [];
            for (var i = 0; i < x.length; i++) { o.push(r(x[i])); }
            return o;
        }
        return typeof x === "number" ? Math.round(x * 10000) / 10000 : x;
    }

    /** A fresh project with one 1920x1080, 30 fps, 10 s comp open in the viewer. */
    function freshComp(name) {
        try { app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES); } catch (e) {}
        app.newProject();
        var comp = app.project.items.addComp(name || "Test", 1920, 1080, 1, 10, 30);
        comp.openInViewer();
        return comp;
    }

    function solid(comp, name) {
        return comp.layers.addSolid([0.2, 0.5, 0.8], name || "Solid", 200, 200, 1);
    }

    function deselectAll(comp) {
        for (var i = 1; i <= comp.numLayers; i++) { comp.layer(i).selected = false; }
    }

    /** Select keys (1-based indices) on a property the way a timeline click does. */
    function selectKeys(layer, prop, indices) {
        layer.selected = true;
        prop.selected = true;
        for (var i = 1; i <= prop.numKeys; i++) { prop.setSelectedAtKey(i, false); }
        for (var k = 0; k < indices.length; k++) { prop.setSelectedAtKey(indices[k], true); }
    }

    function addLayerMarkers(layer, times) {
        for (var i = 0; i < times.length; i++) { layer.property("ADBE Marker").setValueAtTime(times[i], new MarkerValue("m" + i)); }
    }

    function addCompMarkers(comp, times) {
        for (var i = 0; i < times.length; i++) { comp.markerProperty.setValueAtTime(times[i], new MarkerValue("c" + i)); }
    }

    function easeList(list) {
        var o = [];
        for (var i = 0; i < list.length; i++) { o.push([r(list[i].speed), r(list[i].influence)]); }
        return o;
    }

    function dumpKeys(prop) {
        var out = [];
        for (var i = 1; i <= prop.numKeys; i++) {
            out.push({
                t: r(prop.keyTime(i)),
                v: r(prop.keyValue(i)),
                inType: prop.keyInInterpolationType(i),
                outType: prop.keyOutInterpolationType(i),
                inEase: easeList(prop.keyInTemporalEase(i)),
                outEase: easeList(prop.keyOutTemporalEase(i))
            });
        }
        return out;
    }

    function sample(prop, times) {
        var out = [];
        for (var i = 0; i < times.length; i++) { out.push(r(prop.valueAtTime(times[i], false))); }
        return out;
    }

    function call(method, args) {
        return SahajHost.call(method, args || {});
    }

    return {
        ser: ser, r: r, freshComp: freshComp, solid: solid, deselectAll: deselectAll, selectKeys: selectKeys,
        addLayerMarkers: addLayerMarkers, addCompMarkers: addCompMarkers, dumpKeys: dumpKeys, sample: sample, call: call
    };
})();

var SAHAJ_CASES = {};

/** Harness entry point: run one named case, return JSON. */
function sahajTest(name) {
    try {
        if (!SAHAJ_CASES.hasOwnProperty(name)) { return SahajT.ser({ error: "no such case: " + name }); }
        return SahajT.ser(SAHAJ_CASES[name]());
    } catch (e) {
        return SahajT.ser({ error: String(e), line: e.line });
    }
}

/** Harness load check: the host script defined SahajHost and answers. */
function sahajTestInit() {
    return SahajT.ser({ host: typeof SahajHost, info: typeof SahajHost === "object" ? SahajHost.call("core.info", {}) : null });
}
