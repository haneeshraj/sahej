/* Easing and Key Clean cases. See tests/ae/expect.mjs for the expected results. */
(function () {
    var T = SahajT;
    var FD = 1 / 30;

    function args(o) {
        var a = {
            curve: { x1: 0.42, y1: 0, x2: 0.58, y2: 1 }, influenceIn: 33.333, influenceOut: 33.333, speedIn: 0, speedOut: 0,
            write: "cubic", keepSpeed: false, sides: "both", everyKey: false
        };
        for (var k in o) { if (o.hasOwnProperty(k)) { a[k] = o[k]; } }
        return a;
    }

    function rotation(comp, values, times) {
        var layer = T.solid(comp, "Rot");
        var rot = layer.property("ADBE Transform Group").property("ADBE Rotate Z");
        for (var i = 0; i < values.length; i++) { rot.setValueAtTime(times[i], values[i]); }
        T.deselectAll(comp);
        var all = [];
        for (var k = 1; k <= rot.numKeys; k++) { all.push(k); }
        T.selectKeys(layer, rot, all);
        return { layer: layer, rot: rot };
    }

    function ease(prop, k) {
        var i = prop.keyInTemporalEase(k);
        var o = prop.keyOutTemporalEase(k);
        return {
            inS: T.r(i[0].speed), inI: T.r(i[0].influence), outS: T.r(o[0].speed), outI: T.r(o[0].influence),
            n: i.length, inType: prop.keyInInterpolationType(k), outType: prop.keyOutInterpolationType(k)
        };
    }

    SAHAJ_CASES["ez.cubic.1d"] = function () {
        var comp = T.freshComp("EZ cubic");
        var b = rotation(comp, [0, 100], [0, 1]);
        var res = T.call("easing.apply", args({}));
        var read = T.call("easing.read", {});
        return { res: res, k1: ease(b.rot, 1), k2: ease(b.rot, 2), mid: T.r(b.rot.valueAtTime(0.5, false)), read: read };
    };

    SAHAJ_CASES["ez.cubic.back"] = function () {
        var comp = T.freshComp("EZ back");
        var b = rotation(comp, [0, 100], [0, 1]);
        var res = T.call("easing.apply", args({ curve: { x1: 0.34, y1: 1.56, x2: 0.64, y2: 1 } }));
        var peak = 0;
        for (var t = 0; t <= 1; t += FD) { peak = Math.max(peak, b.rot.valueAtTime(t, false)); }
        return { res: res, k1: ease(b.rot, 1), k2: ease(b.rot, 2), peak: T.r(peak) };
    };

    SAHAJ_CASES["ez.cubic.spatial"] = function () {
        var comp = T.freshComp("EZ spatial");
        var layer = T.solid(comp, "Mover");
        var pos = layer.property("ADBE Transform Group").property("ADBE Position");
        pos.setValueAtTime(0, [0, 0]);
        pos.setValueAtTime(1, [300, 400]);
        pos.setSpatialTangentsAtKey(1, [0, 0, 0], [0, 0, 0]);
        pos.setSpatialTangentsAtKey(2, [0, 0, 0], [0, 0, 0]);
        T.deselectAll(comp);
        T.selectKeys(layer, pos, [1, 2]);
        var res = T.call("easing.apply", args({ curve: { x1: 0.5, y1: 0.2, x2: 0.5, y2: 0.8 } }));
        return { res: res, k1: ease(pos, 1), k2: ease(pos, 2) };
    };

    SAHAJ_CASES["ez.influence"] = function () {
        var comp = T.freshComp("EZ influence");
        var b = rotation(comp, [0, 100, 50], [0, 1, 2]);
        var res = T.call("easing.apply", args({ write: "influence", influenceIn: 75, influenceOut: 60 }));
        return { res: res, k1: ease(b.rot, 1), k2: ease(b.rot, 2), k3: ease(b.rot, 3) };
    };

    /** Easy-ease-in style: every selected key's in side, nothing else. */
    SAHAJ_CASES["ez.in.everykey"] = function () {
        var comp = T.freshComp("EZ in");
        var b = rotation(comp, [0, 100, 50], [0, 1, 2]);
        var res = T.call("easing.apply", args({ write: "influence", influenceIn: 33.333, sides: "in", everyKey: true }));
        return { res: res, k1: ease(b.rot, 1), k2: ease(b.rot, 2), k3: ease(b.rot, 3) };
    };

    SAHAJ_CASES["ez.interp"] = function () {
        var comp = T.freshComp("EZ interp");
        var b = rotation(comp, [0, 100, 50], [0, 1, 2]);
        T.call("easing.interp", { type: "bezier", sides: "both" });
        T.selectKeys(b.layer, b.rot, [1]);
        var res = T.call("easing.interp", { type: "hold", sides: "both" });
        var hold = ease(b.rot, 1);
        T.selectKeys(b.layer, b.rot, [1, 2, 3]);
        T.call("easing.interp", { type: "linear", sides: "both" });
        return { res: res, hold: hold, lin: ease(b.rot, 2) };
    };

    SAHAJ_CASES["ez.step"] = function () {
        var comp = T.freshComp("EZ step");
        var b = rotation(comp, [0, 10, 20, 30, 40], [0, 1, 2, 3, 4]);
        T.selectKeys(b.layer, b.rot, [1, 2]);
        var res = T.call("easing.step", { dir: 1 });
        var after = b.rot.selectedKeys.slice(0);
        var back = T.call("easing.step", { dir: -1 });
        var afterBack = b.rot.selectedKeys.slice(0);
        T.selectKeys(b.layer, b.rot, [4, 5]);
        var end = T.call("easing.step", { dir: 1 });
        return { res: res, after: after, back: back, afterBack: afterBack, end: end };
    };

    /** A straight line keyed on every frame: everything between the ends goes, even at 0. */
    SAHAJ_CASES["kc.line"] = function () {
        var comp = T.freshComp("KC line");
        var v = [], t = [];
        for (var i = 0; i <= 30; i++) { v.push(i * 10); t.push(i * FD); }
        var b = rotation(comp, v, t);
        T.deselectAll(comp);
        b.layer.selected = true;
        b.rot.selected = true;
        for (var k = 1; k <= b.rot.numKeys; k++) { b.rot.setSelectedAtKey(k, false); }
        var res = T.call("keyClean.apply", { tolerance: 0 });
        return { res: res, n: b.rot.numKeys, mid: T.r(b.rot.valueAtTime(0.5, false)) };
    };

    /** A sine keyed on every frame: nothing goes at 0; at 2 degrees some go and the curve stays within 2. */
    SAHAJ_CASES["kc.sine"] = function () {
        var comp = T.freshComp("KC sine");
        var v = [], t = [];
        for (var i = 0; i <= 60; i++) { v.push(Math.sin(i / 60 * Math.PI * 2) * 90); t.push(i * FD); }
        var b = rotation(comp, v, t);
        var exact = T.call("keyClean.apply", { tolerance: 0 });
        var n0 = b.rot.numKeys;
        T.selectKeys(b.layer, b.rot, (function () { var a = []; for (var k = 1; k <= b.rot.numKeys; k++) { a.push(k); } return a; })());
        var res = T.call("keyClean.apply", { tolerance: 2 });
        var worst = 0;
        for (var j = 0; j <= 60; j++) { worst = Math.max(worst, Math.abs(b.rot.valueAtTime(j * FD, false) - v[j])); }
        return { exact: exact, n0: n0, res: res, n: b.rot.numKeys, worst: T.r(worst) };
    };

    SAHAJ_CASES["kc.hold"] = function () {
        var comp = T.freshComp("KC hold");
        var b = rotation(comp, [0, 0, 0, 0], [0, 1, 2, 3]);
        b.rot.setInterpolationTypeAtKey(2, KeyframeInterpolationType.LINEAR, KeyframeInterpolationType.HOLD);
        var res = T.call("keyClean.apply", { tolerance: 0 });
        return { res: res, n: b.rot.numKeys, t2: T.r(b.rot.keyTime(2)) };
    };
})();
