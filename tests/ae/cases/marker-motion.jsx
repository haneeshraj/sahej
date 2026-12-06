/* Marker Motion cases. See tests/ae/run.mjs for the expected results. */
(function () {
    var T = SahajT;
    var FD = 1 / 30;

    /** Rotation 100 -> 120 over one frame at 0 s, both keys selected. */
    function rotationBase(comp) {
        var layer = T.solid(comp, "Spinner");
        var rot = layer.property("ADBE Transform Group").property("ADBE Rotate Z");
        rot.setValueAtTime(0, 100);
        rot.setValueAtTime(FD, 120);
        T.deselectAll(comp);
        T.selectKeys(layer, rot, [1, 2]);
        return { layer: layer, rot: rot };
    }

    function args(o) {
        var a = {
            operation: "copier", source: "layer", output: "keys", growMethod: "step", offsetFrames: 0,
            truncate: true, clearRange: true, bounce: { enabled: false, amount: 5, frequency: 75, resistance: 100 }
        };
        for (var k in o) { if (o.hasOwnProperty(k)) { a[k] = o[k]; } }
        return a;
    }

    SAHAJ_CASES["mm.copier.layer"] = function () {
        var comp = T.freshComp("MM copier");
        var b = rotationBase(comp);
        T.addLayerMarkers(b.layer, [2, 4, 6]);
        var res = T.call("markerMotion.apply", args({}));
        return { res: res, keys: T.dumpKeys(b.rot) };
    };

    SAHAJ_CASES["mm.grow.comp"] = function () {
        var comp = T.freshComp("MM grow");
        var b = rotationBase(comp);
        T.addCompMarkers(comp, [1, 2, 3, 4, 5]);
        var res = T.call("markerMotion.apply", args({ operation: "grow", source: "comp" }));
        return { res: res, keys: T.dumpKeys(b.rot) };
    };

    /** Eased keys keep their ease; a marker on the source keys leaves them alone. */
    SAHAJ_CASES["mm.copier.ease"] = function () {
        var comp = T.freshComp("MM ease");
        var layer = T.solid(comp, "Fader");
        var op = layer.property("ADBE Transform Group").property("ADBE Opacity");
        op.setValueAtTime(0, 0);
        op.setValueAtTime(10 * FD, 100);
        op.setTemporalEaseAtKey(1, [new KeyframeEase(0, 75)], [new KeyframeEase(0, 75)]);
        op.setTemporalEaseAtKey(2, [new KeyframeEase(0, 90)], [new KeyframeEase(0, 90)]);
        T.deselectAll(comp);
        T.selectKeys(layer, op, [1, 2]);
        T.addLayerMarkers(layer, [0, 3]);
        var res = T.call("markerMotion.apply", args({}));
        return { res: res, keys: T.dumpKeys(op) };
    };

    /** Position grows by its 2D change; copies that would overlap are cut at the next marker. */
    SAHAJ_CASES["mm.grow.position.truncate"] = function () {
        var comp = T.freshComp("MM position");
        var layer = T.solid(comp, "Mover");
        var pos = layer.property("ADBE Transform Group").property("ADBE Position");
        pos.setValueAtTime(0, [100, 100]);
        pos.setValueAtTime(15 * FD, [200, 150]);
        pos.setValueAtTime(30 * FD, [300, 100]);
        T.deselectAll(comp);
        T.selectKeys(layer, pos, [1, 2, 3]);
        T.addLayerMarkers(layer, [2, 2.5]);
        var res = T.call("markerMotion.apply", args({ operation: "grow" }));
        return { res: res, keys: T.dumpKeys(pos) };
    };

    /** Clearing removes an unrelated key inside a destination range. */
    SAHAJ_CASES["mm.clear"] = function () {
        var comp = T.freshComp("MM clear");
        var b = rotationBase(comp);
        b.rot.setValueAtTime(5, 0);
        b.rot.setValueAtTime(5 + 0.5 * FD, 999);
        T.deselectAll(comp);
        T.selectKeys(b.layer, b.rot, [1, 2]);
        T.addLayerMarkers(b.layer, [5]);
        var res = T.call("markerMotion.apply", args({}));
        return { res: res, keys: T.dumpKeys(b.rot) };
    };

    /** Live output: each mode in its own fresh comp, sampled through the real expression engine. */
    function live(name, extra, times) {
        var comp = T.freshComp(name);
        var b = rotationBase(comp);
        T.addCompMarkers(comp, [1, 2, 3]);
        var a = args({ output: "live", source: "comp" });
        for (var k in extra) { if (extra.hasOwnProperty(k)) { a[k] = extra[k]; } }
        var res = T.call("markerMotion.apply", a);
        var first = T.sample(b.rot, times);
        var again = T.sample(b.rot, times);
        return { res: res, samples: first, again: again, err: b.rot.expressionError, expr: b.rot.expression, layer: b.layer, rot: b.rot, comp: comp };
    }

    SAHAJ_CASES["mm.live.copier"] = function () {
        var o = live("MM live copier", {}, [0.5, 1, 1 + FD, 1.5, 2, 2 + FD, 3 + FD]);
        return { res: o.res, samples: o.samples, again: o.again, err: o.err, expr: o.expr };
    };

    SAHAJ_CASES["mm.live.grow"] = function () {
        var o = live("MM live grow", { operation: "grow" }, [0.5, 1, 1 + FD, 2, 2 + FD, 3, 3 + FD]);
        return { res: o.res, samples: o.samples, again: o.again, err: o.err, expr: o.expr };
    };

    SAHAJ_CASES["mm.live.integrate"] = function () {
        var o = live("MM live integrate", { operation: "grow", growMethod: "integrate" }, [0.5, 1, 1 + FD, 1 + 2 * FD, 2, 2 + FD]);
        return { res: o.res, samples: o.samples, again: o.again, err: o.err, expr: o.expr };
    };

    /** Re-applying another mode replaces the expression; Remove live clears it. */
    SAHAJ_CASES["mm.live.replace"] = function () {
        var o = live("MM live replace", { operation: "grow", growMethod: "integrate" }, [2]);
        var res2 = T.call("markerMotion.apply", args({ output: "live", source: "comp" }));
        var copier = T.sample(o.rot, [1.5, 2, 2 + FD]);
        T.deselectAll(o.comp);
        o.layer.selected = true;
        var removed = T.call("markerMotion.removeLive", {});
        return { res2: res2, copier: copier, removed: removed, exprAfter: o.rot.expression };
    };

    SAHAJ_CASES["mm.errors"] = function () {
        var comp = T.freshComp("MM errors");
        var b = rotationBase(comp);
        var noMarkers = T.call("markerMotion.apply", args({}));
        var noCompMarkers = T.call("markerMotion.apply", args({ source: "comp" }));
        T.deselectAll(comp);
        b.rot.setSelectedAtKey(1, false);
        b.rot.setSelectedAtKey(2, false);
        b.rot.selected = false;
        var noSel = T.call("markerMotion.apply", args({}));
        return { noMarkers: noMarkers, noCompMarkers: noCompMarkers, noSel: noSel };
    };
})();
