/* Loop, Wiggle and Overshoot cases. See tests/ae/expect.mjs for the expected results. */
(function () {
    var T = SahajT;

    function xf(l, m) {
        return l.property("ADBE Transform Group").property(m);
    }

    function pick(comp, layer) {
        T.deselectAll(comp);
        layer.selected = true;
    }

    function linearKeys(prop, times, values) {
        for (var i = 0; i < times.length; i++) { prop.setValueAtTime(times[i], values[i]); }
        for (var k = 1; k <= prop.numKeys; k++) {
            prop.setInterpolationTypeAtKey(k, KeyframeInterpolationType.LINEAR, KeyframeInterpolationType.LINEAR);
        }
    }

    function times(from, to, step) {
        var o = [];
        for (var t = from; t <= to + 1e-9; t += step) { o.push(t); }
        return o;
    }

    SAHAJ_CASES["mo.loop"] = function () {
        var comp = T.freshComp("Loop");
        var l = T.solid(comp, "Box");
        linearKeys(xf(l, "ADBE Position"), [0, 1], [[100, 100], [300, 100]]);
        linearKeys(xf(l, "ADBE Rotate Z"), [0, 1], [0, 90]);
        var plain = T.solid(comp, "Plain");
        pick(comp, plain);
        var e1 = T.call("loop.apply", { type: "cycle", side: "out" });
        l = comp.layer("Box");
        pick(comp, l);
        var res = T.call("loop.apply", { type: "cycle", side: "out" });
        var cycle = {
            pos: T.sample(xf(l, "ADBE Position"), [0.5, 1.5, 2.5]),
            rot: T.sample(xf(l, "ADBE Rotate Z"), [0.25, 1.25])
        };
        // Only Rotation selected: ping-pong replaces its cycle.
        T.deselectAll(comp);
        l.selected = true;
        xf(l, "ADBE Rotate Z").selected = true;
        var res2 = T.call("loop.apply", { type: "pingpong", side: "out" });
        var pong = T.sample(xf(l, "ADBE Rotate Z"), [0.75, 1.25]);
        var posStill = xf(l, "ADBE Position").expression.split("\n")[0];
        pick(comp, l);
        var rm = T.call("loop.remove", {});
        var after = [xf(l, "ADBE Position").expression, xf(l, "ADBE Rotate Z").expression];
        var e2 = T.call("loop.remove", {});
        return { e1: e1, res: res, cycle: cycle, res2: res2, pong: pong, posStill: posStill, rm: rm, after: after, e2: e2 };
    };

    SAHAJ_CASES["mo.wiggle"] = function () {
        var comp = T.freshComp("Wiggle");
        var l = T.solid(comp, "Box");
        xf(l, "ADBE Position").setValue([500, 400]);
        pick(comp, l);
        var res = T.call("wiggle.apply", { frequency: 2, amount: 50, seed: 3, loop: 0, axes: "all", sliders: false });
        var ts = times(0, 3, 0.1);
        var all = T.sample(xf(l, "ADBE Position"), ts);
        var yOnly = T.call("wiggle.apply", { frequency: 2, amount: 50, seed: 3, loop: 0, axes: "y", sliders: false });
        var ys = T.sample(xf(l, "ADBE Position"), ts);
        var looped = T.call("wiggle.apply", { frequency: 2, amount: 50, seed: 3, loop: 2, axes: "all", sliders: false });
        var loopA = T.sample(xf(l, "ADBE Position"), [0, 0.3, 1.7, 1.9999]);
        var loopB = T.sample(xf(l, "ADBE Position"), [2, 2.3, 3.7, 3.9999]);
        var withSliders = T.call("wiggle.apply", { frequency: 2, amount: 50, seed: 3, loop: 0, axes: "all", sliders: true });
        // Rotation gets its own sliders: the Position wiggle keeps its amount.
        pick(comp, l);
        xf(l, "ADBE Rotate Z").selected = true;
        var rotSliders = T.call("wiggle.apply", { frequency: 1, amount: 10, seed: 3, loop: 0, axes: "all", sliders: true });
        xf(l, "ADBE Rotate Z").selected = false;
        var fx = l.property("ADBE Effect Parade");
        var sliderNames = [];
        for (var i = 1; i <= fx.numProperties; i++) { sliderNames.push(fx.property(i).name); }
        var posAmount = fx.property("Position Wiggle Amount").property(1).value;
        fx.property("Position Wiggle Amount").property(1).setValue(0);
        var still = T.sample(xf(l, "ADBE Position"), [0.4, 1.3]);
        pick(comp, l);
        var rm = T.call("wiggle.remove", {});
        var left = l.property("ADBE Effect Parade").numProperties;
        var expr = xf(l, "ADBE Position").expression;
        // Separated dimensions: X and Y wiggle on their own.
        var s = T.solid(comp, "Split");
        xf(s, "ADBE Position").dimensionsSeparated = true;
        pick(comp, s);
        var sep = T.call("wiggle.apply", { frequency: 3, amount: 20, seed: 1, loop: 0, axes: "all", sliders: false });
        var sepExpr = [xf(s, "ADBE Position_0").expression !== "", xf(s, "ADBE Position_1").expression !== ""];
        return {
            res: res, all: all, yOnly: yOnly, ys: ys, looped: looped, loopA: loopA, loopB: loopB, withSliders: withSliders,
            rotSliders: rotSliders, posAmount: posAmount, sliderNames: sliderNames, still: still, rm: rm, left: left, expr: expr, sep: sep, sepExpr: sepExpr
        };
    };

    /** A move from 200 to 800 px in x over one second, linear: it arrives at 600 px/s. */
    function mover(comp, name) {
        var l = T.solid(comp, name);
        linearKeys(xf(l, "ADBE Position"), [0, 1], [[200, 500], [800, 500]]);
        return comp.layer(name);
    }

    SAHAJ_CASES["mo.overshoot.live"] = function () {
        var comp = T.freshComp("Overshoot live");
        var a = mover(comp, "Inertia");
        pick(comp, a);
        var inertia = T.call("overshoot.apply", { kind: "inertia", amount: 100, frequency: 3, decay: 6, output: "live" });
        var b = mover(comp, "Bounce");
        pick(comp, b);
        var bounce = T.call("overshoot.apply", { kind: "bounce", amount: 50, frequency: 2, decay: 6, output: "live" });
        var ts = times(0.5, 2.5, 1 / 30);
        a = comp.layer("Inertia");
        b = comp.layer("Bounce");
        var out = {
            inertia: inertia, bounce: bounce, ts: ts,
            ia: T.sample(xf(a, "ADBE Position"), ts), ba: T.sample(xf(b, "ADBE Position"), ts),
            err: [xf(a, "ADBE Position").expressionError, xf(b, "ADBE Position").expressionError]
        };
        // Removing Bounce leaves Inertia alone.
        T.deselectAll(comp);
        a.selected = true;
        b.selected = true;
        out.rm = T.call("overshoot.remove", { kind: "bounce" });
        out.left = [xf(comp.layer("Inertia"), "ADBE Position").expression !== "", xf(comp.layer("Bounce"), "ADBE Position").expression !== ""];
        return out;
    };

    SAHAJ_CASES["mo.overshoot.keys"] = function () {
        var comp = T.freshComp("Overshoot keys");
        // Inertia on a number: Rotation from 0 to 180 degrees in one second, linear.
        var a = T.solid(comp, "Turn");
        linearKeys(xf(a, "ADBE Rotate Z"), [0, 1], [0, 180]);
        a = comp.layer("Turn");
        T.deselectAll(comp);
        T.selectKeys(a, xf(a, "ADBE Rotate Z"), [2]);
        var inertia = T.call("overshoot.apply", { kind: "inertia", amount: 100, frequency: 3, decay: 6, output: "keys" });
        var rot = xf(comp.layer("Turn"), "ADBE Rotate Z");
        var ts = times(0, 2.5, 1 / 120);
        var out = { inertia: inertia, rotKeys: T.dumpKeys(rot), ts: ts, rot: T.sample(rot, ts) };

        // Bounce on Position (a spatial value): the path stays a straight line.
        var b = mover(comp, "Drop");
        T.deselectAll(comp);
        T.selectKeys(b, xf(b, "ADBE Position"), [2]);
        out.bounce = T.call("overshoot.apply", { kind: "bounce", amount: 50, frequency: 2, decay: 6, output: "keys" });
        var pos = xf(comp.layer("Drop"), "ADBE Position");
        out.posKeys = T.dumpKeys(pos);
        out.pos = T.sample(pos, ts);

        // Again on the same key: it no longer ends the move, so nothing is added.
        T.deselectAll(comp);
        T.selectKeys(comp.layer("Drop"), pos, [2]);
        out.again = T.call("overshoot.apply", { kind: "bounce", amount: 50, frequency: 2, decay: 6, output: "keys" });

        // Eased in: it arrives at rest, so there is nothing to carry on.
        var c = mover(comp, "Eased");
        var cp = xf(c, "ADBE Position");
        cp.setTemporalEaseAtKey(2, [new KeyframeEase(0, 75)], [new KeyframeEase(0, 75)]);
        cp.setInterpolationTypeAtKey(2, KeyframeInterpolationType.BEZIER, KeyframeInterpolationType.BEZIER);
        T.deselectAll(comp);
        T.selectKeys(comp.layer("Eased"), cp, [2]);
        out.eased = T.call("overshoot.apply", { kind: "inertia", amount: 100, frequency: 3, decay: 6, output: "keys" });
        return out;
    };
})();
