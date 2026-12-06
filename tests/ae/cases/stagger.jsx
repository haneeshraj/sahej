/* Stagger cases. See tests/ae/expect.mjs for the expected results. */
(function () {
    var T = SahajT;
    var FD = 1 / 30;

    function args(o) {
        var a = {
            method: "interval", type: "layers", keyUnit: "auto", order: "top", direction: "forward", mode: "in",
            intervalFrames: 3, align: "first", groupSize: 1, randomize: false, seed: 1,
            curve: { x1: 0, y1: 0, x2: 1, y2: 1 }, durationType: "custom", durationFrames: 30
        };
        for (var k in o) { if (o.hasOwnProperty(k)) { a[k] = o[k]; } }
        return a;
    }

    /** n solids; the timeline then reads L1 (top) ... Ln (bottom). */
    function layers(comp, n, seconds) {
        for (var i = n; i >= 1; i--) {
            var l = T.solid(comp, "L" + i);
            if (seconds) { l.outPoint = seconds; }
        }
        T.deselectAll(comp);
        for (var j = 1; j <= n; j++) { comp.layer(j).selected = true; }
    }

    function inPoints(comp) {
        var out = [];
        for (var i = 1; i <= comp.numLayers; i++) { out.push({ name: comp.layer(i).name, t: T.r(comp.layer(i).inPoint) }); }
        return out;
    }

    SAHAJ_CASES["sg.layers.interval"] = function () {
        var comp = T.freshComp("SG interval");
        layers(comp, 4);
        var res = T.call("stagger.apply", args({}));
        return { res: res, layers: inPoints(comp) };
    };

    SAHAJ_CASES["sg.layers.bottom.groups"] = function () {
        var comp = T.freshComp("SG groups");
        layers(comp, 4);
        var res = T.call("stagger.apply", args({ order: "bottom", groupSize: 2, intervalFrames: 5 }));
        return { res: res, layers: inPoints(comp) };
    };

    SAHAJ_CASES["sg.layers.chain"] = function () {
        var comp = T.freshComp("SG chain");
        layers(comp, 4, 1);
        var res = T.call("stagger.apply", args({ mode: "out", intervalFrames: 6 }));
        return { res: res, layers: inPoints(comp) };
    };

    SAHAJ_CASES["sg.layers.cti.backward"] = function () {
        var comp = T.freshComp("SG backward");
        layers(comp, 3, 1);
        comp.time = 2;
        var res = T.call("stagger.apply", args({ align: "cti", direction: "backward", intervalFrames: 10 }));
        return { res: res, layers: inPoints(comp) };
    };

    SAHAJ_CASES["sg.layers.graph"] = function () {
        var comp = T.freshComp("SG graph");
        layers(comp, 5, 1);
        var res = T.call("stagger.apply", args({ method: "graph", durationFrames: 40 }));
        return { res: res, layers: inPoints(comp) };
    };

    SAHAJ_CASES["sg.layers.workarea"] = function () {
        var comp = T.freshComp("SG work area");
        layers(comp, 4, 1);
        comp.workAreaDuration = 3;
        comp.workAreaStart = 1;
        var res = T.call("stagger.apply", args({ method: "graph", durationType: "workArea" }));
        return { res: res, layers: inPoints(comp) };
    };

    /** Picked order: select L3, then L1, then L2. */
    SAHAJ_CASES["sg.layers.picked"] = function () {
        var comp = T.freshComp("SG picked");
        layers(comp, 3, 1);
        T.deselectAll(comp);
        comp.layer(3).selected = true;
        comp.layer(1).selected = true;
        comp.layer(2).selected = true;
        var res = T.call("stagger.apply", args({ order: "selection", intervalFrames: 4 }));
        return { res: res, layers: inPoints(comp) };
    };

    SAHAJ_CASES["sg.layers.random"] = function () {
        var comp = T.freshComp("SG random");
        layers(comp, 6, 1);
        var res = T.call("stagger.apply", args({ randomize: true, seed: 42, intervalFrames: 2 }));
        var first = inPoints(comp);
        // Same seed again from the same start: same result.
        for (var i = 1; i <= comp.numLayers; i++) { comp.layer(i).startTime = 0; }
        T.call("stagger.apply", args({ randomize: true, seed: 42, intervalFrames: 2 }));
        return { res: res, first: first, second: inPoints(comp) };
    };

    /** Opacity 0 -> 100 over 10 frames on three layers; stagger the keys by layer. */
    function keyLayers(comp) {
        var props = [];
        for (var i = 3; i >= 1; i--) { T.solid(comp, "K" + i); }
        T.deselectAll(comp);
        for (var j = 1; j <= 3; j++) {
            var op = comp.layer(j).property("ADBE Transform Group").property("ADBE Opacity");
            op.setValueAtTime(0, 0);
            op.setValueAtTime(10 * FD, 100);
            props.push(op);
        }
        props[1].setTemporalEaseAtKey(2, [new KeyframeEase(0, 80)], [new KeyframeEase(0, 80)]);
        for (var k = 1; k <= 3; k++) { T.selectKeys(comp.layer(k), props[k - 1], [1, 2]); }
        return props;
    }

    SAHAJ_CASES["sg.keys.layers"] = function () {
        var comp = T.freshComp("SG keys");
        var props = keyLayers(comp);
        var res = T.call("stagger.apply", args({ type: "keys", intervalFrames: 4 }));
        return {
            res: res,
            k1: T.dumpKeys(props[0]), k2: T.dumpKeys(props[1]), k3: T.dumpKeys(props[2]),
            sel2: props[1].selectedKeys.length,
            sel: [props[0].selectedKeys.length, props[1].selectedKeys.length, props[2].selectedKeys.length],
            layers: inPoints(comp)
        };
    };

    SAHAJ_CASES["sg.keys.each"] = function () {
        var comp = T.freshComp("SG each key");
        var layer = T.solid(comp, "Each");
        var rot = layer.property("ADBE Transform Group").property("ADBE Rotate Z");
        for (var i = 0; i < 4; i++) { rot.setValueAtTime(i * FD, i * 10); }
        T.deselectAll(comp);
        T.selectKeys(layer, rot, [1, 2, 3, 4]);
        var res = T.call("stagger.apply", args({ type: "keys", intervalFrames: 3 }));
        return { res: res, keys: T.dumpKeys(rot) };
    };

    /** A key that is not selected sits where a moved key would land: refuse, change nothing. */
    SAHAJ_CASES["sg.keys.collision"] = function () {
        var comp = T.freshComp("SG collision");
        var layer = T.solid(comp, "Collide");
        var rot = layer.property("ADBE Transform Group").property("ADBE Rotate Z");
        rot.setValueAtTime(0, 0);
        rot.setValueAtTime(FD, 10);
        rot.setValueAtTime(5 * FD, 50);
        T.deselectAll(comp);
        T.selectKeys(layer, rot, [1, 2]);
        var res = T.call("stagger.apply", args({ type: "keys", keyUnit: "key", intervalFrames: 5 }));
        return { res: res, keys: T.dumpKeys(rot) };
    };

    SAHAJ_CASES["sg.errors"] = function () {
        var comp = T.freshComp("SG errors");
        layers(comp, 1);
        var one = T.call("stagger.apply", args({}));
        T.deselectAll(comp);
        var keys = T.call("stagger.apply", args({ type: "keys" }));
        return { one: one, keys: keys };
    };
})();
