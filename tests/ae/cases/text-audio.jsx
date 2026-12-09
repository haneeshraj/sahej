/* Beat Markers, Counter, Split Text and Split Shapes cases. See tests/ae/expect.mjs. */
(function () {
    var T = SahajT;

    function xf(l, m) {
        return l.property("ADBE Transform Group").property(m);
    }

    function pick(comp, layers) {
        T.deselectAll(comp);
        for (var i = 0; i < layers.length; i++) { layers[i].selected = true; }
    }

    function markerList(markers) {
        var o = [];
        for (var i = 1; i <= markers.numKeys; i++) { o.push([T.r(markers.keyTime(i)), markers.keyValue(i).comment]); }
        return o;
    }

    function itemNames() {
        var o = [];
        for (var i = 1; i <= app.project.numItems; i++) { o.push(app.project.item(i).name); }
        return o;
    }

    function layerNames(comp) {
        var o = [];
        for (var i = 1; i <= comp.numLayers; i++) { o.push(comp.layer(i).name); }
        return o;
    }

    // ---- Beat Markers ----

    SAHAJ_CASES["bt.find"] = function () {
        var comp = T.freshComp("Beats");
        var footage = app.project.importFile(new ImportOptions(new File(SAHAJ_TEST_AUDIO)));
        var other = comp.layers.add(footage);
        other.name = "Other";
        var music = comp.layers.add(footage);
        music.name = "Music";
        var items = itemNames();
        pick(comp, []);
        var e1 = T.call("beats.find", { sensitivity: 10, minGap: 4, target: "layer" });
        music = comp.layer("Music");
        pick(comp, [music]);
        music.property("ADBE Marker").setValueAtTime(5, new MarkerValue("Keep me"));
        var low = T.call("beats.find", { sensitivity: 10, minGap: 4, target: "layer" });
        var lowMarkers = markerList(comp.layer("Music").property("ADBE Marker"));
        // Again, more sensitive: the earlier beats are replaced, other markers stay.
        pick(comp, [comp.layer("Music")]);
        var high = T.call("beats.find", { sensitivity: 90, minGap: 4, target: "layer" });
        var highMarkers = markerList(comp.layer("Music").property("ADBE Marker"));
        pick(comp, [comp.layer("Music")]);
        var onComp = T.call("beats.find", { sensitivity: 10, minGap: 4, target: "comp" });
        var compMarkers = markerList(comp.markerProperty);
        var after = {
            layers: layerNames(comp),
            items: itemNames(),
            audio: [comp.layer("Other").audioEnabled, comp.layer("Music").audioEnabled],
            selected: [comp.layer("Other").selected, comp.layer("Music").selected]
        };
        pick(comp, [comp.layer("Music")]);
        var clear = T.call("beats.clear", { target: "layer" });
        var cleared = markerList(comp.layer("Music").property("ADBE Marker"));
        var clearComp = T.call("beats.clear", { target: "comp" });
        return {
            e1: e1, items: items, low: low, lowMarkers: lowMarkers, high: high, highMarkers: highMarkers, onComp: onComp,
            compMarkers: compMarkers, after: after, clear: clear, cleared: cleared, clearComp: clearComp
        };
    };

    // ---- Counter ----

    SAHAJ_CASES["ct.counter"] = function () {
        var comp = T.freshComp("Counter");
        comp.time = 1;
        pick(comp, []);
        var fmt = { start: 0, end: 12345.6, frames: 30, decimals: 1, thousands: ",", decimalMark: ".", prefix: "$", suffix: "", easeOut: true };
        var made = T.call("counter.apply", fmt);
        var l = comp.layer("Counter");
        var doc = l.property("ADBE Text Properties").property("ADBE Text Document");
        var text = [doc.valueAtTime(0.5, false).text, doc.valueAtTime(1, false).text, doc.valueAtTime(2, false).text, doc.valueAtTime(5, false).text];
        var slider = l.property("ADBE Effect Parade").property("Counter").property(1);
        var keys = T.dumpKeys(slider);
        // Update the same layer with a new format: one slider, new keys.
        pick(comp, [l]);
        comp.time = 2;
        var upd = T.call("counter.apply", { start: 100, end: -2500, frames: 15, decimals: 0, thousands: ".", decimalMark: ".", prefix: "", suffix: " pts", easeOut: false });
        l = comp.layer("Counter");
        doc = l.property("ADBE Text Properties").property("ADBE Text Document");
        var text2 = [doc.valueAtTime(2, false).text, doc.valueAtTime(2.5, false).text, doc.valueAtTime(3, false).text];
        var sliders = l.property("ADBE Effect Parade").numProperties;
        var keys2 = T.dumpKeys(l.property("ADBE Effect Parade").property("Counter").property(1));
        // A text layer of its own, with an expression of its own on Source Text.
        var own = comp.layers.addText("Score");
        own.name = "Score";
        own.property("ADBE Text Properties").property("ADBE Text Document").expression = '"x"';
        pick(comp, [comp.layer("Score")]);
        var replaced = SahajHost.call("counter.apply", { start: 0, end: 5000000, frames: 10, decimals: 0, thousands: "", decimalMark: ".", prefix: "", suffix: "", easeOut: false });
        var big = comp.layer("Score").property("ADBE Text Properties").property("ADBE Text Document").valueAtTime(9, false).text;
        return { made: made, text: text, keys: keys, upd: upd, text2: text2, sliders: sliders, keys2: keys2, replaced: replaced, big: big };
    };

    // ---- Split Text ----

    /** After Effects' composition position of a layer-space point, through an expression. */
    function toComp(comp, layer, p) {
        var probe = comp.layer("Probe");
        var prop = probe.property("ADBE Effect Parade").property(1).property(1);
        // By index when given one: split pieces share names ("l", "o").
        var ref = typeof layer === "number" ? String(layer) : '"' + layer + '"';
        prop.expression = "thisComp.layer(" + ref + ").toComp([" + p[0] + ", " + p[1] + ", 0])";
        var v = prop.valueAtTime(comp.time, false);
        return [T.r(v[0]), T.r(v[1])];
    }

    function rectCenter(l, t) {
        var r = l.sourceRectAtTime(t, false);
        return [r.left + r.width / 2, r.top + r.height / 2];
    }

    /**
     * Each drawn character's ink box in the text layer's space, measured independently: outline
     * the text, show one glyph group at a time and ask After Effects for the outline's bounds.
     */
    function glyphRects(comp, layer) {
        T.deselectAll(comp);
        layer.selected = true;
        app.executeCommand(app.findMenuCommandId("Create Shapes from Text") || 3781);
        layer.enabled = true;
        var outlines = comp.layer(layer.index - 1);
        outlines.name = "Outlines";
        var n = outlines.property("ADBE Root Vectors Group").numProperties;
        var out = [];
        for (var i = 1; i <= n; i++) {
            for (var k = 1; k <= n; k++) { comp.layer("Outlines").property("ADBE Root Vectors Group").property(k).enabled = k === i; }
            var r = comp.layer("Outlines").sourceRectAtTime(comp.time, false);
            out.push(T.r([r.left, r.top, r.left + r.width, r.top + r.height]));
        }
        comp.layer("Outlines").remove();
        return out;
    }

    /** The composition position of the middle of glyphs [from, to) of a layer. */
    function inkCenter(comp, layerName, rects, from, to) {
        var b = [Infinity, Infinity, -Infinity, -Infinity];
        for (var i = from; i < to; i++) {
            b = [Math.min(b[0], rects[i][0]), Math.min(b[1], rects[i][1]), Math.max(b[2], rects[i][2]), Math.max(b[3], rects[i][3])];
        }
        return toComp(comp, layerName, [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]);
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

    function probeLayer(comp) {
        var p = comp.layers.addNull();
        p.name = "Probe";
        p.property("ADBE Effect Parade").addProperty("ADBE Point Control");
        return comp.layer("Probe");
    }

    /** Every non-probe layer: name, text, ink centre in the composition, anchor, whether it shows. */
    function pieces(comp) {
        var o = [];
        for (var i = 1; i <= comp.numLayers; i++) {
            var l = comp.layer(i);
            if (l.name === "Probe") { continue; }
            var info = { name: l.name, enabled: l.enabled, selected: l.selected };
            if (l instanceof TextLayer) {
                info.text = l.property("ADBE Text Properties").property("ADBE Text Document").valueAtTime(comp.time, false).text;
                var c = rectCenter(l, comp.time);
                info.ink = toComp(comp, i, c);
                info.inkLocal = T.r(c);
                info.anchor = T.r(xf(l, "ADBE Anchor Point").value);
            }
            o.push(info);
        }
        return o;
    }

    SAHAJ_CASES["sp.text"] = function () {
        var comp = T.freshComp("Split");
        probeLayer(comp);
        var l = textLayer(comp, "Title", "Hello World", 120);
        xf(l, "ADBE Position").setValue([400, 500]);
        xf(l, "ADBE Rotate Z").setValue(12);
        xf(l, "ADBE Scale").setValue([90, 110]);
        var l2 = textLayer(comp, "Title2", "Hello World", 90);
        xf(l2, "ADBE Position").setValue([900, 800]);
        xf(l2, "ADBE Rotate Z").setValue(-25);
        var rects = glyphRects(comp, comp.layer("Title"));
        var letterWant = [];
        for (var i = 0; i < rects.length; i++) { letterWant.push(inkCenter(comp, "Title", rects, i, i + 1)); }
        var rects2 = glyphRects(comp, comp.layer("Title2"));
        var wordWant = [inkCenter(comp, "Title2", rects2, 0, 5), inkCenter(comp, "Title2", rects2, 5, 10)];
        pick(comp, [comp.layer("Title")]);
        var letters = T.call("split.text", { by: "letters", anchor: "center", original: "hide" });
        pick(comp, [comp.layer("Title2")]);
        var words = T.call("split.text", { by: "words", anchor: "keep", original: "delete" });
        return { letterWant: letterWant, wordWant: wordWant, letters: letters, words: words, pieces: pieces(comp) };
    };

    SAHAJ_CASES["sp.lines"] = function () {
        var comp = T.freshComp("Lines");
        probeLayer(comp);
        var l = textLayer(comp, "Two", "First line\rSecond", 80);
        xf(l, "ADBE Position").setValue([300, 300]);
        var box = comp.layers.addBoxText([420, 600], "alpha beta gamma delta epsilon");
        box.name = "Box";
        var bd = box.property("ADBE Text Properties").property("ADBE Text Document");
        var td = bd.value;
        td.fontSize = 60;
        bd.setValue(td);
        xf(comp.layer("Box"), "ADBE Position").setValue([1300, 500]);
        var twoRects = glyphRects(comp, comp.layer("Two"));
        var boxRects = glyphRects(comp, comp.layer("Box"));
        var origins = { Two: toComp(comp, "Two", [0, 0]), Box: toComp(comp, "Box", [0, 0]) };
        pick(comp, [comp.layer("Two"), comp.layer("Box")]);
        var res = T.call("split.text", { by: "lines", anchor: "center", original: "hide" });
        pick(comp, []);
        var e1 = T.call("split.text", { by: "letters", anchor: "center", original: "hide" });
        return { res: res, pieces: pieces(comp), twoRects: twoRects, boxRects: boxRects, origins: origins, e1: e1 };
    };

    // ---- Split Shapes ----

    function rectGroup(l, name, center, size) {
        var root = l.property("ADBE Root Vectors Group");
        root.addProperty("ADBE Vector Group");
        var g = l.property("ADBE Root Vectors Group").property(l.property("ADBE Root Vectors Group").numProperties);
        g.name = name;
        var c = g.property("ADBE Vectors Group");
        c.addProperty("ADBE Vector Shape - Rect");
        g = l.property("ADBE Root Vectors Group").property(name);
        g.property("ADBE Vectors Group").property(1).property("ADBE Vector Rect Size").setValue(size);
        g.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill");
        g = l.property("ADBE Root Vectors Group").property(name);
        g.property("ADBE Vector Transform Group").property("ADBE Vector Position").setValue(center);
    }

    function compBox(comp, l) {
        var r = l.sourceRectAtTime(comp.time, false);
        var a = toComp(comp, l.index, [r.left, r.top]);
        var b = toComp(comp, l.index, [r.left + r.width, r.top + r.height]);
        return [a[0], a[1], b[0], b[1]];
    }

    SAHAJ_CASES["sp.explode"] = function () {
        var comp = T.freshComp("Explode");
        probeLayer(comp);
        var l = comp.layers.addShape();
        l.name = "Logo";
        rectGroup(l, "Left", [-200, 0], [100, 80]);
        rectGroup(comp.layer("Logo"), "Middle", [0, 50], [60, 60]);
        rectGroup(comp.layer("Logo"), "Right", [250, -40], [120, 40]);
        xf(comp.layer("Logo"), "ADBE Rotate Z").setValue(20);
        // Each group's place, measured one at a time on the original.
        var want = [];
        var names = ["Left", "Middle", "Right"];
        for (var i = 0; i < 3; i++) {
            for (var k = 0; k < 3; k++) { comp.layer("Logo").property("ADBE Root Vectors Group").property(names[k]).enabled = k === i; }
            want.push(compBox(comp, comp.layer("Logo")));
        }
        for (var j = 0; j < 3; j++) { comp.layer("Logo").property("ADBE Root Vectors Group").property(names[j]).enabled = true; }
        pick(comp, [comp.layer("Logo")]);
        var res = T.call("split.shapes", { anchor: "center", original: "hide" });
        var got = [];
        for (var n = 0; n < 3; n++) {
            var p = comp.layer(names[n]);
            var r = p.sourceRectAtTime(comp.time, false);
            got.push({
                name: p.name, groups: p.property("ADBE Root Vectors Group").numProperties, box: compBox(comp, p), anchor: T.r(xf(p, "ADBE Anchor Point").value),
                center: T.r([r.left + r.width / 2, r.top + r.height / 2]), index: p.index
            });
        }
        var single = comp.layers.addShape();
        single.name = "Single";
        rectGroup(single, "Only", [0, 0], [50, 50]);
        pick(comp, [comp.layer("Single")]);
        var e1 = T.call("split.shapes", { anchor: "center", original: "hide" });
        return { want: want, res: res, got: got, original: comp.layer("Logo").enabled, e1: e1 };
    };
})();
