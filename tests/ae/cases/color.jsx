/* Color cases. See tests/ae/expect.mjs for the expected results.
 * Colors are read back from After Effects after expressions run (valueAtTime(t, false)), so a
 * linked color is checked by what it shows, not by its expression text alone. */
(function () {
    var T = SahajT;

    var PAL = { id: "p1", name: "Primaries", swatches: [
        { id: "s1", name: "Red", color: "#ff0000" },
        { id: "s2", name: "Green", color: "#00ff00" },
        { id: "s3", name: "Blue", color: "#0000ff" }
    ] };

    function col(c) {
        return [c[0], c[1], c[2], 1];
    }

    /** The n-th (1-based) property with this match name under a group, depth first. */
    function find(group, match, n) {
        var count = 0;
        var hit = null;
        function walk(g) {
            for (var i = 1; i <= g.numProperties && !hit; i++) {
                var p = g.property(i);
                if (p.matchName === match) {
                    count++;
                    if (count === (n || 1)) { hit = p; return; }
                }
                if (p.propertyType !== PropertyType.PROPERTY) { walk(p); }
            }
        }
        walk(group);
        return hit;
    }

    function fill(l, n) {
        var f = find(l.property("ADBE Root Vectors Group"), "ADBE Vector Graphic - Fill", n);
        return f ? f.property("ADBE Vector Fill Color") : null;
    }

    function stroke(l, n) {
        var s = find(l.property("ADBE Root Vectors Group"), "ADBE Vector Graphic - Stroke", n);
        return s ? s.property("ADBE Vector Stroke Color") : null;
    }

    /** A shape layer with `groups` rectangles, each with a fill and/or a stroke. */
    function shape(comp, name, fillColor, strokeColor, groups) {
        var s = comp.layers.addShape();
        s.name = name;
        groups = groups || 1;
        for (var g = 1; g <= groups; g++) {
            s.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
            s.property("ADBE Root Vectors Group").property(g).property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Rect");
            if (fillColor) { s.property("ADBE Root Vectors Group").property(g).property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill"); }
            if (strokeColor) { s.property("ADBE Root Vectors Group").property(g).property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Stroke"); }
        }
        for (var k = 1; k <= groups; k++) {
            if (fillColor) { fill(s, k).setValue(col(fillColor)); }
            if (strokeColor) { stroke(s, k).setValue(col(strokeColor)); }
        }
        return s;
    }

    function docProp(l) {
        return l.property("ADBE Text Properties").property("ADBE Text Document");
    }

    function text(comp, name, fillColor) {
        var t = comp.layers.addText("Hello");
        t.name = name;
        var p = docProp(t);
        var d = p.value;
        d.applyFill = true;
        d.fillColor = fillColor || [1, 1, 1];
        d.applyStroke = false;
        p.setValue(d);
        return t;
    }

    function textColors(l) {
        var d = docProp(l).value;
        return { fill: d.applyFill ? T.r(d.fillColor) : null, stroke: d.applyStroke ? T.r(d.strokeColor) : null };
    }

    function animColor(l) {
        var a = l.property("ADBE Text Properties").property("ADBE Text Animators").property("Sahaj Color");
        if (!a) { return null; }
        var p = a.property("ADBE Text Animator Properties").property("ADBE Text Fill Color");
        return p ? { v: T.r(p.valueAtTime(0, false)), linked: !!p.expression, selectors: a.property("ADBE Text Selectors").numProperties } : null;
    }

    function fillFx(l) {
        var e = l.property("ADBE Effect Parade").property("Sahaj Fill");
        return e ? e.property("ADBE Fill-0002") : null;
    }

    function v(p) {
        return p ? T.r(p.valueAtTime(0, false)) : null;
    }

    function pick(comp, names) {
        T.deselectAll(comp);
        for (var i = 0; i < names.length; i++) { comp.layer(names[i]).selected = true; }
    }

    function deselectProps(comp) {
        var sp = comp.selectedProperties;
        for (var i = sp.length - 1; i >= 0; i--) { try { sp[i].selected = false; } catch (e) {} }
    }

    function linkTo(comp, name, swatchId, palette) {
        pick(comp, [name]);
        return T.call("color.apply", { color: [0, 0, 0], target: "auto", link: { palette: palette || PAL, swatchId: swatchId } });
    }

    function paletteComp() {
        for (var i = 1; i <= app.project.numItems; i++) {
            var it = app.project.item(i);
            if (it instanceof CompItem && it.name === "Sahaj Palettes") { return it; }
        }
        return null;
    }

    function withColor(p, id, hex) {
        var out = { id: p.id, name: p.name, swatches: [] };
        for (var i = 0; i < p.swatches.length; i++) {
            var s = p.swatches[i];
            out.swatches.push({ id: s.id, name: s.name, color: s.id === id ? hex : s.color });
        }
        return out;
    }

    SAHAJ_CASES["col.apply.shape"] = function () {
        var comp = T.freshComp("COL shape");
        var s = shape(comp, "S", [0.5, 0.5, 0.5], [0, 0, 0]);
        pick(comp, ["S"]);
        var r1 = T.call("color.apply", { color: [1, 0, 0], target: "auto", link: null });
        var a1 = { f: v(fill(s)), s: v(stroke(s)) };
        var r2 = T.call("color.apply", { color: [0, 1, 0], target: "stroke", link: null });
        var a2 = { f: v(fill(s)), s: v(stroke(s)) };
        var r3 = T.call("color.apply", { color: [0, 0, 1], target: "both", link: null });
        var a3 = { f: v(fill(s)), s: v(stroke(s)) };
        var o = shape(comp, "O", null, [0, 0, 0]);
        pick(comp, ["O"]);
        var r4 = T.call("color.apply", { color: [1, 1, 0], target: "auto", link: null });
        // A keyed fill gets a key at the playhead.
        var k = shape(comp, "K", [0, 0, 0], null);
        fill(k).setValueAtTime(0, [0, 0, 0, 1]);
        fill(k).setValueAtTime(2, [1, 1, 1, 1]);
        comp.time = 1;
        pick(comp, ["K"]);
        var r5 = T.call("color.apply", { color: [1, 0, 0], target: "auto", link: null });
        comp.time = 0;
        return { r1: r1, a1: a1, r2: r2, a2: a2, r3: r3, a3: a3, r4: r4, o: v(stroke(o)), r5: r5, kKeys: T.dumpKeys(fill(k)) };
    };

    SAHAJ_CASES["col.apply.text"] = function () {
        var comp = T.freshComp("COL text");
        var t = text(comp, "T");
        pick(comp, ["T"]);
        var r1 = T.call("color.apply", { color: [1, 0, 0], target: "auto", link: null });
        var a1 = textColors(t);
        var r2 = T.call("color.apply", { color: [0, 0, 1], target: "stroke", link: null });
        var a2 = textColors(t);
        var p = docProp(t);
        p.setValueAtTime(0, p.value);
        var d = p.value;
        d.text = "Bye";
        p.setValueAtTime(1, d);
        var r3 = T.call("color.apply", { color: [0, 1, 0], target: "fill", link: null });
        var k1 = p.keyValue(1);
        var k2 = p.keyValue(2);
        return { r1: r1, a1: a1, r2: r2, a2: a2, r3: r3, keys: [T.r(k1.fillColor), T.r(k2.fillColor)], texts: [k1.text, k2.text], anim: animColor(t) };
    };

    SAHAJ_CASES["col.apply.solid"] = function () {
        var comp = T.freshComp("COL solid");
        var a = comp.layers.addSolid([0.2, 0.5, 0.8], "A", 100, 100, 1);
        var b = comp.layers.addSolid([0.2, 0.5, 0.8], "B", 100, 100, 1);
        var n = comp.layers.addNull();
        n.name = "N";
        pick(comp, ["A", "B", "N"]);
        var r1 = T.call("color.apply", { color: [1, 0.5, 0], target: "auto", link: null });
        var selNames = [];
        for (var i = 0; i < comp.selectedLayers.length; i++) { selNames.push(comp.selectedLayers[i].name); }
        return {
            r1: r1, a: v(fillFx(a)), b: v(fillFx(b)), src: T.r(a.source.mainSource.color), nfx: n.property("ADBE Effect Parade").numProperties,
            selProps: comp.selectedProperties.length, sel: selNames
        };
    };

    SAHAJ_CASES["col.link"] = function () {
        var comp = T.freshComp("COL link");
        var s = shape(comp, "S", [0.5, 0.5, 0.5], [0, 0, 0]);
        var t = text(comp, "T");
        var a = comp.layers.addSolid([0.2, 0.5, 0.8], "A", 100, 100, 1);
        pick(comp, ["S", "T", "A"]);
        var r1 = T.call("color.apply", { color: [0, 0, 0], target: "auto", link: { palette: PAL, swatchId: "s2" } });
        var before = { s: v(fill(s)), stroke: v(stroke(s)), t: animColor(t), a: v(fillFx(a)), expr: fill(s).expression, err: fill(s).expressionError };
        var r2 = T.call("color.syncPalette", { palette: withColor(PAL, "s2", "#ffff00") });
        var after = { s: v(fill(s)), t: animColor(t), a: v(fillFx(a)) };
        var pc = paletteComp();
        var info = {
            layers: pc.numLayers, name: pc.layer(1).name, fx: pc.layer(1).property("ADBE Effect Parade").numProperties,
            fx1: pc.layer(1).property("ADBE Effect Parade").property(1).name, folder: pc.parentFolder.name, textDoc: textColors(t)
        };
        var r3 = T.call("color.syncPalette", { palette: withColor(PAL, "s2", "#ffff00") });
        var r4 = T.call("color.syncPalette", { palette: { id: "zz", name: "Z", swatches: [] } });
        // A swatch added in the panel appears in the project on the next sync.
        var more = withColor(PAL, "s2", "#ffff00");
        more.swatches.push({ id: "s4", name: "White", color: "#ffffff" });
        var r5 = T.call("color.syncPalette", { palette: more });
        return { r1: r1, before: before, r2: r2, after: after, info: info, r3: r3, r4: r4, r5: r5, fxAfter: pc.layer(1).property("ADBE Effect Parade").numProperties };
    };

    SAHAJ_CASES["col.unlink"] = function () {
        var comp = T.freshComp("COL unlink");
        var s = shape(comp, "S", [0.5, 0.5, 0.5], null);
        var t = text(comp, "T");
        pick(comp, ["S", "T"]);
        T.call("color.apply", { color: [0, 0, 0], target: "auto", link: { palette: PAL, swatchId: "s3" } });
        var r1 = T.call("color.unlink", { scope: "selection" });
        var r2 = T.call("color.unlink", { scope: "selection" });
        return { r1: r1, r2: r2, s: v(fill(s)), sExpr: fill(s).expression, t: animColor(t) };
    };

    SAHAJ_CASES["col.props"] = function () {
        var comp = T.freshComp("COL props");
        var s = shape(comp, "S", [0.5, 0.5, 0.5], [0, 0, 0], 2);
        T.deselectAll(comp);
        fill(s, 2).selected = true;
        var n1 = comp.selectedProperties.length;
        var r1 = T.call("color.apply", { color: [1, 0, 0], target: "auto", link: null });
        var a1 = { f1: v(fill(s, 1)), f2: v(fill(s, 2)), s1: v(stroke(s, 1)), s2: v(stroke(s, 2)) };
        deselectProps(comp);
        s.property("ADBE Root Vectors Group").property(1).selected = true;
        var n2 = comp.selectedProperties.length;
        var r2 = T.call("color.apply", { color: [0, 0, 1], target: "auto", link: null });
        var a2 = { f1: v(fill(s, 1)), f2: v(fill(s, 2)), s1: v(stroke(s, 1)), s2: v(stroke(s, 2)) };
        return { n1: n1, r1: r1, a1: a1, n2: n2, r2: r2, a2: a2 };
    };

    SAHAJ_CASES["col.extract"] = function () {
        var comp = T.freshComp("COL extract");
        shape(comp, "S", [1, 0, 0], [0, 0, 1]);
        text(comp, "T");
        comp.layers.addSolid([0.2, 0.5, 0.8], "A", 100, 100, 1);
        var h = shape(comp, "H", [0, 1, 0], null);
        find(h.property("ADBE Root Vectors Group"), "ADBE Vector Graphic - Fill", 1).enabled = false;
        T.deselectAll(comp);
        var r1 = T.call("color.extract", { tolerance: 0.02 });
        pick(comp, ["S"]);
        var r2 = T.call("color.extract", { tolerance: 0.02 });
        return { r1: r1, r2: r2 };
    };

    SAHAJ_CASES["col.replace"] = function () {
        var comp = T.freshComp("COL replace");
        var s = shape(comp, "S", [1, 0, 0], [0, 0, 0]);
        var k = shape(comp, "K", [1, 0, 0], null);
        fill(k).setValueAtTime(0, [1, 0, 0, 1]);
        fill(k).setValueAtTime(1, [0, 0, 1, 1]);
        var t = text(comp, "T", [1, 0, 0]);
        var a = comp.layers.addSolid([1, 0, 0], "A", 100, 100, 1);
        var l = shape(comp, "L", [0.5, 0.5, 0.5], null);
        linkTo(comp, "L", "s1");
        var nr = shape(comp, "N", [0.98, 0.02, 0], null);
        var fr = shape(comp, "F", [0.8, 0, 0], null);
        T.deselectAll(comp);
        var r1 = T.call("color.replace", { scope: "comp", from: [1, 0, 0], to: [0, 1, 0], tolerance: 0.03 });
        return {
            r1: r1, s: v(fill(s)), stroke: v(stroke(s)), k: [T.r(fill(k).keyValue(1)), T.r(fill(k).keyValue(2))], t: textColors(t), a: T.r(a.source.mainSource.color),
            l: v(fill(l)), lExpr: !!fill(l).expression, n: v(fill(nr)), f: v(fill(fr))
        };
    };

    SAHAJ_CASES["col.adjust"] = function () {
        var comp = T.freshComp("COL adjust");
        var s = shape(comp, "S", [1, 0, 0], null);
        var k = shape(comp, "K", [1, 0, 0], null);
        fill(k).setValueAtTime(0, [1, 0, 0, 1]);
        fill(k).setValueAtTime(1, [0, 0, 1, 1]);
        var t = text(comp, "T", [1, 0, 0]);
        var l = shape(comp, "L", [0.5, 0.5, 0.5], null);
        linkTo(comp, "L", "s1");
        pick(comp, ["S", "K", "T", "L"]);
        var r1 = T.call("color.adjust", { target: "auto", hue: 120, saturation: 0, brightness: 0 });
        var a1 = { s: v(fill(s)), k: [T.r(fill(k).keyValue(1)), T.r(fill(k).keyValue(2))], t: textColors(t), l: v(fill(l)) };
        pick(comp, ["S"]);
        var r2 = T.call("color.adjust", { target: "auto", hue: 0, saturation: 0, brightness: -50 });
        return { r1: r1, a1: a1, r2: r2, s2: v(fill(s)) };
    };

    SAHAJ_CASES["col.swap"] = function () {
        var comp = T.freshComp("COL swap");
        var a = shape(comp, "A", [1, 0, 0], [0, 0, 0]);
        var b = shape(comp, "B", [0, 0, 1], [0, 0, 0]);
        pick(comp, ["A", "B"]);
        var r1 = T.call("color.swap", { target: "auto" });
        var a1 = { a: v(fill(a)), b: v(fill(b)) };
        var c = shape(comp, "C", [0, 1, 0], null);
        pick(comp, ["A", "B", "C"]);
        var e1 = T.call("color.swap", { target: "auto" });
        fill(b).setValueAtTime(0, [0, 0, 0, 1]);
        fill(b).setValueAtTime(1, [1, 1, 1, 1]);
        pick(comp, ["A", "B"]);
        var e2 = T.call("color.swap", { target: "auto" });
        var d = shape(comp, "D", [0.5, 0.5, 0.5], null);
        linkTo(comp, "C", "s1");
        pick(comp, ["C", "D"]);
        var r2 = T.call("color.swap", { target: "auto" });
        return { r1: r1, a1: a1, e1: e1, e2: e2, r2: r2, c: v(fill(c)), cExpr: !!fill(c).expression, d: v(fill(d)), dExpr: !!fill(d).expression };
    };

    SAHAJ_CASES["col.randomize"] = function () {
        var comp = T.freshComp("COL random");
        var names = [];
        for (var i = 0; i < 8; i++) {
            shape(comp, "R" + i, [0.5, 0.5, 0.5], null);
            names.push("R" + i);
        }
        pick(comp, names);
        var r1 = T.call("color.randomize", { palette: PAL, target: "auto", link: false, seed: 7 });
        var out = [];
        for (var j = 0; j < names.length; j++) { out.push(v(fill(comp.layer(names[j])))); }
        var r2 = T.call("color.randomize", { palette: PAL, target: "auto", link: true, seed: 7 });
        var linked = 0;
        for (var m = 0; m < names.length; m++) { if (fill(comp.layer(names[m])).expression) { linked++; } }
        return { r1: r1, out: out, r2: r2, linked: linked };
    };

    SAHAJ_CASES["col.cycle"] = function () {
        var comp = T.freshComp("COL cycle");
        var a = shape(comp, "A", [0.5, 0.5, 0.5], null);
        var b = shape(comp, "B", [0.5, 0.5, 0.5], null);
        linkTo(comp, "A", "s1");
        linkTo(comp, "B", "s3");
        pick(comp, ["A", "B"]);
        var r1 = T.call("color.cycle", { palette: PAL, step: 1 });
        var a1 = [v(fill(a)), v(fill(b))];
        var r2 = T.call("color.cycle", { palette: PAL, step: -1 });
        var a2 = [v(fill(a)), v(fill(b))];
        shape(comp, "C", [0.5, 0.5, 0.5], null);
        pick(comp, ["C"]);
        var e1 = T.call("color.cycle", { palette: PAL, step: 1 });
        return { r1: r1, a1: a1, r2: r2, a2: a2, e1: e1 };
    };

    SAHAJ_CASES["col.retarget"] = function () {
        var comp = T.freshComp("COL retarget");
        var a = shape(comp, "A", [0.5, 0.5, 0.5], null);
        var b = shape(comp, "B", [0.5, 0.5, 0.5], null);
        var c = shape(comp, "C", [0.5, 0.5, 0.5], null);
        linkTo(comp, "A", "s1");
        linkTo(comp, "B", "s2");
        linkTo(comp, "C", "s3");
        var warm = { id: "p2", name: "Warm", swatches: [
            { id: "w1", name: "Orange", color: "#ff8800" },
            { id: "w2", name: "Yellow", color: "#ffee00" },
            { id: "w3", name: "Brown", color: "#663300" }
        ] };
        T.deselectAll(comp);
        var r1 = T.call("color.retarget", { palette: warm, scope: "comp", match: "order" });
        var a1 = [v(fill(a)), v(fill(b)), v(fill(c))];
        var r2 = T.call("color.retarget", { palette: PAL, scope: "comp", match: "nearest" });
        var a2 = [v(fill(a)), v(fill(b)), v(fill(c))];
        var r3 = T.call("color.retarget", { palette: PAL, scope: "comp", match: "nearest" });
        return { r1: r1, a1: a1, r2: r2, a2: a2, r3: r3 };
    };

    SAHAJ_CASES["col.select"] = function () {
        var comp = T.freshComp("COL select");
        shape(comp, "A", [0.5, 0.5, 0.5], null);
        shape(comp, "B", [0.5, 0.5, 0.5], null);
        shape(comp, "C", [0.5, 0.5, 0.5], null);
        linkTo(comp, "A", "s1");
        linkTo(comp, "B", "s1");
        linkTo(comp, "C", "s2");
        T.deselectAll(comp);
        function names() {
            var o = [];
            for (var i = 0; i < comp.selectedLayers.length; i++) { o.push(comp.selectedLayers[i].name); }
            return o.sort();
        }
        var r1 = T.call("color.selectLinked", { paletteId: "p1", swatchId: "s1" });
        var sel1 = names();
        var r2 = T.call("color.selectLinked", { paletteId: "p1", swatchId: null });
        var sel2 = names();
        var r3 = T.call("color.selectLinked", { paletteId: "zz", swatchId: null });
        return { r1: r1, sel1: sel1, r2: r2, sel2: sel2, r3: r3 };
    };

    SAHAJ_CASES["col.errors"] = function () {
        var comp = T.freshComp("COL errors");
        shape(comp, "S", [1, 0, 0], null);
        T.deselectAll(comp);
        var e1 = T.call("color.apply", { color: [1, 0, 0], target: "auto", link: null });
        pick(comp, ["S"]);
        var e2 = T.call("color.apply", { color: [1, 0, 0], target: "auto", link: { palette: { id: "bad id!", name: "X", swatches: [] }, swatchId: "a" } });
        var e3 = T.call("color.apply", { color: [1, 0, 0], target: "auto", link: { palette: PAL, swatchId: "nope" } });
        var e4 = T.call("color.randomize", { palette: { id: "p9", name: "Empty", swatches: [] }, target: "auto", link: false, seed: 1 });
        var n = comp.layers.addNull();
        n.name = "N";
        pick(comp, ["N"]);
        var e5 = T.call("color.apply", { color: [1, 0, 0], target: "auto", link: null });
        return { e1: e1, e2: e2, e3: e3, e4: e4, e5: e5, palettes: !!paletteComp() };
    };
})();
