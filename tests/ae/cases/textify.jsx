/* Textify cases: the animators, their timing, and the extras. See tests/ae/expect.mjs. */
(function () {
    var T = SahajT;

    /** Every property Textify can add, in src/core/textify.ts's order. */
    var MATCH = [
        "ADBE Text Opacity", "ADBE Text Scale 3D", "ADBE Text Position 3D", "ADBE Text Rotation", "ADBE Text Rotation X",
        "ADBE Text Rotation Y", "ADBE Text Blur", "ADBE Text Tracking Amount", "ADBE Text Skew", "ADBE Text Skew Axis",
        "ADBE Text Anchor Point 3D", "ADBE Text Line Spacing", "ADBE Text Character Offset", "ADBE Text Character Replace", "ADBE Text Fill Color"
    ];

    function xf(l, m) {
        return l.property("ADBE Transform Group").property(m);
    }

    function pick(comp, layers) {
        T.deselectAll(comp);
        for (var i = 0; i < layers.length; i++) { layers[i].selected = true; }
    }

    function textLayer(comp, name, text, size) {
        var l = comp.layers.addText(text);
        l.name = name;
        var doc = l.property("ADBE Text Properties").property("ADBE Text Document");
        var td = doc.value;
        td.fontSize = size;
        td.applyFill = true;
        td.fillColor = [1, 1, 1];
        doc.setValue(td);
        return comp.layer(name);
    }

    function setText(l, text) {
        var doc = l.property("ADBE Text Properties").property("ADBE Text Document");
        var td = doc.value;
        td.text = text;
        doc.setValue(td);
    }

    function textAt(l, t) {
        return l.property("ADBE Text Properties").property("ADBE Text Document").valueAtTime(t, false).text;
    }

    function anims(l) {
        return l.property("ADBE Text Properties").property("ADBE Text Animators");
    }

    function grouping(l) {
        return l.property("ADBE Text Properties").property("ADBE Text More Options").property("ADBE Text Anchor Point Option").value;
    }

    /** [left, top, right, bottom] of the text as drawn, animators included. */
    function rect(l, t) {
        var r = l.sourceRectAtTime(t, false);
        return T.r([r.left, r.top, r.left + r.width, r.top + r.height]);
    }

    function rects(l, times) {
        var o = [];
        for (var i = 0; i < times.length; i++) { o.push(rect(l, times[i])); }
        return o;
    }

    /** Each animator: its name, the values of every property Textify can add, and its selectors. */
    function animInfo(l) {
        var out = [];
        var g = anims(l);
        for (var i = 1; i <= g.numProperties; i++) {
            var a = g.property(i);
            var ap = a.property("ADBE Text Animator Properties");
            var values = {};
            for (var k = 0; k < MATCH.length; k++) { values[MATCH[k]] = T.r(ap.property(MATCH[k]).value); }
            var sels = [];
            var sg = a.property("ADBE Text Selectors");
            for (var s = 1; s <= sg.numProperties; s++) {
                var sel = sg.property(s);
                var info = { name: sel.name, match: sel.matchName };
                if (sel.matchName === "ADBE Text Expressible Selector") {
                    var amount = sel.property("ADBE Text Expressible Amount");
                    info.basedOn = sel.property("ADBE Text Range Type2").value;
                    info.expr = amount.expression;
                    info.error = amount.expressionError;
                }
                sels.push(info);
            }
            out.push({ name: a.name, values: values, sels: sels });
        }
        return out;
    }

    /** [name, match name, slider value] for each effect. */
    function effectList(l) {
        var out = [];
        var fx = l.property("ADBE Effect Parade");
        for (var i = 1; i <= fx.numProperties; i++) {
            var e = fx.property(i);
            out.push([e.name, e.matchName, e.matchName === "ADBE Slider Control" ? T.r(e.property(1).value) : null]);
        }
        return out;
    }

    function layerNames(comp) {
        var o = [];
        for (var i = 1; i <= comp.numLayers; i++) { o.push(comp.layer(i).name); }
        return o;
    }

    function probe(comp) {
        var p = comp.layers.addNull();
        p.name = "Probe";
        p.property("ADBE Effect Parade").addProperty("ADBE Point Control");
        return comp.layer("Probe");
    }

    /** An expression's value on the probe at time t: a point in the composition. */
    function evalAt(comp, expr, t) {
        var prop = comp.layer("Probe").property("ADBE Effect Parade").property(1).property(1);
        prop.expression = expr;
        var v = prop.valueAtTime(t, false);
        var err = prop.expressionError;
        prop.expression = "";
        return err ? "error: " + err : T.r([v[0], v[1]]);
    }

    function toComp(comp, name, p, t) {
        return evalAt(comp, 'thisComp.layer("' + name + '").toComp([' + p[0] + ", " + p[1] + ", 0])", t);
    }

    function recipe(patch) {
        var r = { inProps: [{ id: "positionY", value: [200] }], outProps: [{ id: "positionY", value: [200] }], basedOn: "characters", order: "forward", stagger: 3, speed: 8, bounce: 0, pivot: "auto" };
        for (var k in patch) { if (patch.hasOwnProperty(k)) { r[k] = patch[k]; } }
        return r;
    }

    // ---- Textify ----

    SAHAJ_CASES["tx.apply"] = function () {
        var comp = T.freshComp("Textify");
        var l = textLayer(comp, "Title", "HHHHH", 100);
        var rest = rect(l, 5);
        pick(comp, [l]);
        var res = T.call("textify.apply", recipe({}));
        l = comp.layer("Title");
        var times = [0, 4 / 30, 0.5, 5, 10 - 1 / 30];
        var drawn = rects(l, times);
        return { res: res, rest: rest, times: times, rects: drawn, anims: animInfo(l), effects: effectList(l), grouping: grouping(l), perChar: l.threeDPerChar };
    };

    SAHAJ_CASES["tx.bounce"] = function () {
        var comp = T.freshComp("Bounce");
        var l = textLayer(comp, "Title", "HHHHH", 100);
        var rest = rect(l, 5);
        pick(comp, [l]);
        var res = T.call("textify.apply", recipe({ outProps: [] }));
        l = comp.layer("Title");
        // The sliders under Effects drive it: a bounce and a stagger set there.
        l.property("ADBE Effect Parade").property("Textify Bounce").property(1).setValue(2);
        l.property("ADBE Effect Parade").property("Textify Stagger").property(1).setValue(6);
        var times = [0.25, 0.3, 9.9];
        var drawn = rects(l, times);
        return { res: res, rest: rest, times: times, rects: drawn, anims: animInfo(l) };
    };

    SAHAJ_CASES["tx.reapply"] = function () {
        var comp = T.freshComp("Again");
        var l = textLayer(comp, "Title", "Hello big world", 80);
        // An animator and an effect of the user's own stay.
        anims(l).addProperty("ADBE Text Animator").name = "Mine";
        comp.layer("Title").property("ADBE Effect Parade").addProperty("ADBE Slider Control").name = "Keep";
        pick(comp, [comp.layer("Title")]);
        var look = [{ id: "scale", value: [0] }, { id: "opacity", value: [0] }];
        var first = T.call("textify.apply", recipe({ inProps: look, outProps: look, order: "random", stagger: 2, bounce: 2 }));
        rect(comp.layer("Title"), 0.2);
        var firstAnims = animInfo(comp.layer("Title"));
        pick(comp, [comp.layer("Title")]);
        var second = T.call("textify.apply", recipe({ inProps: [{ id: "opacity", value: [0] }], outProps: [], basedOn: "words", order: "middle", stagger: 5, speed: 12 }));
        l = comp.layer("Title");
        rect(l, 0.2);
        return { first: first, firstAnims: firstAnims, second: second, anims: animInfo(l), effects: effectList(l), grouping: grouping(l) };
    };

    SAHAJ_CASES["tx.remove"] = function () {
        var comp = T.freshComp("Remove");
        var l = textLayer(comp, "Title", "Hello", 80);
        anims(l).addProperty("ADBE Text Animator").name = "Mine";
        comp.layer("Title").property("ADBE Effect Parade").addProperty("ADBE Slider Control").name = "Keep";
        textLayer(comp, "Plain", "Plain", 80);
        pick(comp, [comp.layer("Title")]);
        var applied = T.call("textify.apply", recipe({}));
        // An expression of the user's own reads the speed slider: that slider stays.
        xf(comp.layer("Title"), "ADBE Opacity").expression = 'effect("Textify Speed")(1) * 10';
        pick(comp, [comp.layer("Title"), comp.layer("Plain")]);
        var removed = T.call("textify.remove", {});
        var after = { anims: animInfo(comp.layer("Title")), effects: effectList(comp.layer("Title")) };
        pick(comp, [comp.layer("Title")]);
        var again = T.call("textify.remove", {});
        return { applied: applied, removed: removed, after: after, again: again };
    };

    SAHAJ_CASES["tx.props"] = function () {
        var comp = T.freshComp("Props");
        var l = textLayer(comp, "Title", "Hello\rWorld", 80);
        pick(comp, [l]);
        var ins = [
            { id: "opacity", value: [10] }, { id: "scale", value: [20] }, { id: "positionX", value: [5] }, { id: "positionY", value: [60] },
            { id: "rotation", value: [45] }, { id: "rotationX", value: [30] }, { id: "rotationY", value: [-30] }, { id: "blur", value: [12] },
            { id: "tracking", value: [25] }, { id: "skew", value: [15] }, { id: "skewAxis", value: [40] }, { id: "anchorX", value: [3] },
            { id: "anchorY", value: [-40] }, { id: "lineSpacing", value: [20] }, { id: "charOffset", value: [7] }, { id: "charValue", value: [95] },
            { id: "fill", value: [1, 0.5, 0.25] }
        ];
        var res = T.call("textify.apply", recipe({ inProps: ins, outProps: [{ id: "blur", value: [50] }], basedOn: "lines", order: "backward", stagger: 1, bounce: 1, pivot: "all" }));
        l = comp.layer("Title");
        rect(l, 0.1);
        rect(l, 9.9);
        return { res: res, anims: animInfo(l), perChar: l.threeDPerChar, grouping: grouping(l) };
    };

    SAHAJ_CASES["tx.select"] = function () {
        var comp = T.freshComp("Select");
        textLayer(comp, "Title", "Hello", 80);
        T.solid(comp, "Box");
        T.deselectAll(comp);
        var none = T.call("textify.apply", recipe({}));
        pick(comp, [comp.layer("Box")]);
        var solidOnly = T.call("textify.apply", recipe({}));
        pick(comp, [comp.layer("Box"), comp.layer("Title")]);
        var mixed = T.call("textify.apply", recipe({}));
        pick(comp, [comp.layer("Title")]);
        var empty = T.call("textify.apply", recipe({ inProps: [], outProps: [] }));
        var n = comp.layers.addNull();
        n.name = "Null";
        pick(comp, [comp.layer("Null")]);
        var extraNull = T.call("textify.extra", { kind: "shadow" });
        pick(comp, [comp.layer("Title")]);
        var badKind = T.call("textify.extra", { kind: "sparkles" });
        return { none: none, solidOnly: solidOnly, mixed: mixed, empty: empty, extraNull: extraNull, badKind: badKind };
    };

    // ---- extras ----

    /** Plain ifs: ExtendScript gets a chain of ?: wrong without parentheses. */
    function blendName(l) {
        if (l.blendingMode === BlendingMode.ADD) { return "add"; }
        if (l.blendingMode === BlendingMode.NORMAL) { return "normal"; }
        return String(l.blendingMode);
    }

    function channels(l) {
        var o = [];
        var fx = l.property("ADBE Effect Parade");
        for (var i = 1; i <= fx.numProperties; i++) {
            var e = fx.property(i);
            if (e.matchName !== "ADBE Set Channels") { continue; }
            o.push(e.name);
            o.push([e.property("ADBE Set Channels-0002").value, e.property("ADBE Set Channels-0004").value, e.property("ADBE Set Channels-0006").value, e.property("ADBE Set Channels-0008").value]);
        }
        return o;
    }

    function positions(comp, names, t) {
        var o = [];
        for (var i = 0; i < names.length; i++) {
            var p = xf(comp.layer(names[i]), "ADBE Position");
            o.push(T.r(p.valueAtTime(t, false)));
            if (p.expressionError) { o.push("error: " + p.expressionError); }
        }
        return o;
    }

    SAHAJ_CASES["tx.rgb"] = function () {
        var comp = T.freshComp("RGB");
        var l = textLayer(comp, "Logo", "Logo", 120);
        xf(l, "ADBE Position").setValue([600, 400]);
        pick(comp, [comp.layer("Logo")]);
        var res = T.call("textify.extra", { kind: "rgbSplit" });
        var copies = ["Logo Blue", "Logo Green", "Logo Red"];
        var info = [];
        for (var i = 0; i < copies.length; i++) {
            var c = comp.layer(copies[i]);
            info.push({ name: c.name, enabled: c.enabled, blend: blendName(c), channels: channels(c) });
        }
        var ctl = comp.layer("Logo RGB Split");
        var controls = effectList(ctl);
        var at8 = positions(comp, copies, 1);
        ctl.property("ADBE Effect Parade").property("Split").property(1).setValue(20);
        var at20 = positions(comp, copies, 1);
        ctl.property("ADBE Effect Parade").property("Jitter").property(1).setValue(3);
        var jitter = [positions(comp, copies, 1), positions(comp, copies, 2)];
        setText(comp.layer("Logo"), "Yes");
        var texts = [textAt(comp.layer("Logo Blue"), 1), textAt(comp.layer("Logo Green"), 1), textAt(comp.layer("Logo Red"), 1)];
        return {
            res: res, names: layerNames(comp), info: info, original: comp.layer("Logo").enabled, nullLayer: ctl.nullLayer,
            controls: controls, at8: at8, at20: at20, jitter: jitter, texts: texts
        };
    };

    SAHAJ_CASES["tx.mirror"] = function () {
        var comp = T.freshComp("Mirror");
        probe(comp);
        var l = textLayer(comp, "Title", "Mirror", 120);
        xf(l, "ADBE Position").setValue([800, 500]);
        xf(l, "ADBE Rotate Z").setValue(8);
        xf(l, "ADBE Scale").setValue([110, 90]);
        comp.time = 1;
        var r = comp.layer("Title").sourceRectAtTime(1, false);
        var L = r.left, R = r.left + r.width, Tp = r.top, B = r.top + r.height, h = r.height;
        pick(comp, [comp.layer("Title")]);
        var refl = T.call("textify.extra", { kind: "reflection" });
        pick(comp, [comp.layer("Title")]);
        var shad = T.call("textify.extra", { kind: "shadow" });
        var rl = comp.layer("Title Reflection");
        var sl = comp.layer("Title Shadow");
        var mask = rl.property("ADBE Mask Parade").property(1);
        var out = {
            refl: refl, shad: shad, names: layerNames(comp), h: T.r(h),
            title: [toComp(comp, "Title", [L, B], 1), toComp(comp, "Title", [R, B], 1)],
            below: [toComp(comp, "Title", [L, B + h], 1), toComp(comp, "Title", [R, B + h], 1), toComp(comp, "Title", [L, B + 0.4 * h], 1), toComp(comp, "Title", [R, B + 0.4 * h], 1)],
            reflEdges: [toComp(comp, "Title Reflection", [L, B], 1), toComp(comp, "Title Reflection", [R, B], 1), toComp(comp, "Title Reflection", [L, Tp], 1), toComp(comp, "Title Reflection", [R, Tp], 1)],
            shadEdges: [toComp(comp, "Title Shadow", [L, B], 1), toComp(comp, "Title Shadow", [R, B], 1), toComp(comp, "Title Shadow", [L, Tp], 1), toComp(comp, "Title Shadow", [R, Tp], 1)],
            parents: [rl.parent ? rl.parent.name : null, sl.parent ? sl.parent.name : null],
            scales: [T.r(xf(rl, "ADBE Scale").value), T.r(xf(sl, "ADBE Scale").value)],
            opacity: [T.r(xf(rl, "ADBE Opacity").valueAtTime(1, false)), T.r(xf(sl, "ADBE Opacity").valueAtTime(1, false))],
            mask: [mask.name, T.r(mask.property("ADBE Mask Feather").value)],
            shadowFx: effectList(sl),
            shadowFill: T.r(sl.property("ADBE Effect Parade").property("Shadow color").property("ADBE Fill-0002").value),
            shadowBlur: T.r(sl.property("ADBE Effect Parade").property("Shadow softness").property("ADBE Gaussian Blur 2-0001").value)
        };
        // The text follows the original, and the copies fade with it.
        setText(comp.layer("Title"), "Glass");
        xf(comp.layer("Title"), "ADBE Opacity").setValue(50);
        out.texts = [textAt(comp.layer("Title Reflection"), 1), textAt(comp.layer("Title Shadow"), 1)];
        out.faded = [T.r(xf(comp.layer("Title Reflection"), "ADBE Opacity").valueAtTime(1, false)), T.r(xf(comp.layer("Title Shadow"), "ADBE Opacity").valueAtTime(1, false))];
        // Any layer with a picture takes one, not just text.
        var card = T.solid(comp, "Card");
        pick(comp, [comp.layer("Card")]);
        out.card = T.call("textify.extra", { kind: "shadow" });
        out.cardShadow = comp.layer("Card Shadow") ? comp.layer("Card Shadow").parent.name : null;
        return out;
    };

    SAHAJ_CASES["tx.clip"] = function () {
        var comp = T.freshComp("Clip");
        probe(comp);
        var l = textLayer(comp, "Slide", "Slide", 100);
        xf(l, "ADBE Position").setValue([700.4, 400.6]);
        xf(l, "ADBE Rotate Z").setValue(5);
        // Measured once every piece has settled.
        comp.time = 3;
        pick(comp, [comp.layer("Slide")]);
        var textified = T.call("textify.apply", recipe({}));
        var r = comp.layer("Slide").sourceRectAtTime(3, false);
        var pts = [[r.left, r.top], [r.left + r.width, r.top], [r.left, r.top + r.height], [r.left + r.width, r.top + r.height]];
        var before = [];
        for (var i = 0; i < pts.length; i++) { before.push(toComp(comp, "Slide", pts[i], 3)); }
        var index = comp.layer("Slide").index;
        pick(comp, [comp.layer("Slide")]);
        var res = T.call("textify.extra", { kind: "clip" });
        var box = comp.layer(index);
        var inner = null;
        for (var k = 1; k <= app.project.numItems; k++) { if (app.project.item(k).name === "Slide Box") { inner = app.project.item(k); } }
        var after = [];
        for (var j = 0; j < pts.length; j++) {
            after.push(evalAt(comp, 'thisComp.layer("Slide Box").toComp(comp("Slide Box").layer("Slide").toComp([' + pts[j][0] + ", " + pts[j][1] + ", 0]))", 3));
        }
        var out = {
            textified: textified, res: res, before: before, after: after, box: box.name, size: inner ? [inner.width, inner.height] : null,
            anchor: T.r(xf(box, "ADBE Anchor Point").value), position: T.r(xf(box, "ADBE Position").value),
            innerAnims: inner ? animInfo(inner.layer("Slide")).length : null
        };
        // Parented and 3D layers are left alone.
        var kid = textLayer(comp, "Kid", "Kid", 60);
        kid.parent = comp.layer("Probe");
        var deep = textLayer(comp, "Deep", "Deep", 60);
        deep.threeDLayer = true;
        pick(comp, [comp.layer("Kid"), comp.layer("Deep")]);
        out.skipped = T.call("textify.extra", { kind: "clip" });
        return out;
    };
})();
