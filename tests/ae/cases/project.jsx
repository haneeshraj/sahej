/* Project & Compositions cases: organizing (sort, rename, reverse, grab, trash), compositions
 * (settings, crop, decompose, copy), the timeline and focus groups. See tests/ae/expect.mjs for
 * the expected results. Every case starts from a fresh project. */
(function () {
    var T = SahajT;

    /** A 1x1 PNG, written to disk to have real image footage. */
    var PNG = [137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 4, 0, 0, 0, 181, 28, 12, 2, 0, 0, 0, 11, 73, 68, 65, 84, 120, 218, 99, 100, 96, 0, 0, 0, 6, 0, 2, 48, 129, 208, 47, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130];

    function importPng(name) {
        var f = new File(Folder.temp.fsName + "/sahaj-test-" + name + ".png");
        f.encoding = "BINARY";
        f.open("w");
        var s = "";
        for (var i = 0; i < PNG.length; i++) { s += String.fromCharCode(PNG[i]); }
        f.write(s);
        f.close();
        return app.project.importFile(new ImportOptions(f));
    }

    function pathOf(item) {
        var parts = [];
        var f = item.parentFolder;
        while (f && f !== app.project.rootFolder) { parts.unshift(f.name); f = f.parentFolder; }
        return parts.join("/");
    }

    function names(comp) {
        var o = [];
        for (var i = 1; i <= comp.numLayers; i++) { o.push(comp.layer(i).name); }
        return o;
    }

    function selectedNames(comp) {
        var o = [];
        for (var i = 1; i <= comp.numLayers; i++) { if (comp.layer(i).selected) { o.push(comp.layer(i).name); } }
        return o;
    }

    function pickLayers(comp, layers) {
        T.deselectAll(comp);
        for (var i = 0; i < layers.length; i++) { layers[i].selected = true; }
    }

    function deselectItems() {
        var s = app.project.selection;
        for (var i = 0; i < s.length; i++) { s[i].selected = false; }
    }

    function deselectProps(comp) {
        var sp = comp.selectedProperties;
        for (var i = sp.length - 1; i >= 0; i--) { try { sp[i].selected = false; } catch (e) {} }
    }

    function xf(l, name) {
        return l.property("ADBE Transform Group").property(name);
    }

    function pos(l) {
        return T.r(xf(l, "ADBE Position").value);
    }

    function compNamed(name) {
        for (var i = 1; i <= app.project.numItems; i++) {
            var it = app.project.item(i);
            if (it instanceof CompItem && it.name === name) { return it; }
        }
        return null;
    }

    function countComps(name) {
        var n = 0;
        for (var i = 1; i <= app.project.numItems; i++) {
            var it = app.project.item(i);
            if (it instanceof CompItem && it.name === name) { n++; }
        }
        return n;
    }

    /** Where a layer's anchor point ends up in composition space, read through an expression. */
    function world(comp, layer, t) {
        var probe = comp.layers.addNull();
        var p = xf(probe, "ADBE Position");
        p.expression = 'var L = thisComp.layer("' + layer.name + '"); L.toComp(L.anchorPoint)';
        var v = T.r(p.valueAtTime(t, false));
        probe.remove();
        return [v[0], v[1]];
    }

    function wa(comp) {
        return [T.r(comp.workAreaStart), T.r(comp.workAreaStart + comp.workAreaDuration)];
    }

    // ---- Organize -------------------------------------------------------------------------------

    SAHAJ_CASES["prj.sort"] = function () {
        var comp = T.freshComp("PRJ sort");
        var proj = app.project;
        var stuff = proj.items.addFolder("Stuff");
        var empty = proj.items.addFolder("Empty");
        var c2 = proj.items.addComp("Second", 100, 100, 1, 1, 30);
        c2.parentFolder = stuff;
        var keep = proj.items.addComp("render final", 100, 100, 1, 1, 30);
        keep.parentFolder = stuff;
        var ph = proj.importPlaceholder("Gone", 100, 100, 30, 1);
        ph.parentFolder = stuff;
        var sl = T.solid(comp, "Red");
        var img = importPng("used");
        img.parentFolder = stuff;
        comp.layers.add(img);
        var spare = importPng("spare");
        var args = {
            folders: { comps: "Comps", video: "Video", audio: "Audio", images: "Assets/Images", design: "Design", solids: "Solids", missing: "Missing", old: "Old" },
            removeEmpty: false, removeUnused: false, ignore: "render*", selectedFolder: false, labels: true, dryRun: true
        };
        var dry = T.call("project.sort", args);
        var afterDry = pathOf(c2);
        args.dryRun = false;
        var r1 = T.call("project.sort", args);
        var where = { comp: pathOf(comp), c2: pathOf(c2), keep: pathOf(keep), ph: pathOf(ph), solid: pathOf(sl.source), img: pathOf(img), spare: pathOf(spare), empty: pathOf(empty), stuff: pathOf(stuff) };
        var labels = { comp: comp.label, img: img.label, ph: ph.label };
        var r2 = T.call("project.sort", args);
        args.removeUnused = true;
        args.dryRun = true;
        var r3 = T.call("project.sort", args);
        return { dry: dry, afterDry: afterDry, r1: r1, where: where, labels: labels, r2: r2, r3: r3 };
    };

    SAHAJ_CASES["prj.rename"] = function () {
        var comp = T.freshComp("PRJ rename");
        var a = T.solid(comp, "Alpha");
        var b = T.solid(comp, "Beta");
        var c = T.solid(comp, "Gamma");
        var ref = T.solid(comp, "Ref");
        var op = xf(ref, "ADBE Opacity");
        op.expression = 'thisComp.layer("Beta").transform.opacity';
        pickLayers(comp, [a, b, c]);
        var args = { target: "layers", mode: "pattern", pattern: "[name]-[index:2]", find: "", replace: "", matchCase: false, regex: false, fixExpressions: true, dryRun: true };
        var dry = T.call("project.rename", args);
        var namesDry = names(comp);
        args.dryRun = false;
        var r1 = T.call("project.rename", args);
        var names1 = names(comp);
        var expr = op.expression;
        var exprError = op.expressionError;
        pickLayers(comp, [a, b, c]);
        var r2 = T.call("project.rename", { target: "layers", mode: "replace", pattern: "", find: "-0(\\d)", replace: "_$1", matchCase: false, regex: true, fixExpressions: false, dryRun: false });
        var names2 = names(comp);
        pickLayers(comp, [a, b, c]);
        var r3 = T.call("project.rename", { target: "layers", mode: "pattern", pattern: "[upper] [index#<]", find: "", replace: "", matchCase: false, regex: false, fixExpressions: false, dryRun: false });
        var names3 = names(comp);
        pickLayers(comp, [a]);
        var r4 = T.call("project.rename", { target: "layers", mode: "replace", pattern: "", find: "alpha", replace: "$1 cost", matchCase: false, regex: false, fixExpressions: false, dryRun: false });
        var names4 = names(comp);
        var shot = app.project.items.addComp("Shot", 100, 100, 1, 1, 30);
        // (T.freshComp would start a new project, so the second composition is added directly.)
        var other = app.project.items.addComp("PRJ rename refs", 200, 200, 1, 5, 30);
        var holder = other.layers.addSolid([0.5, 0.5, 0.5], "Holder", 100, 100, 1);
        xf(holder, "ADBE Rotate Z").expression = "comp('Shot').duration + comp(\"PRJ rename\").layer(\"Ref\").index";
        holder.locked = true;
        deselectItems();
        shot.selected = true;
        var r5 = T.call("project.rename", { target: "items", mode: "pattern", pattern: "[name] v[index=2]", find: "", replace: "", matchCase: false, regex: false, fixExpressions: true, dryRun: false });
        var exprItems = xf(other.layer("Holder"), "ADBE Rotate Z").expression;
        comp.openInViewer();
        pickLayers(comp, [ref]);
        var r6 = T.call("project.rename", { target: "layers", mode: "replace", pattern: "", find: "Ref", replace: "Control", matchCase: true, regex: false, fixExpressions: true, dryRun: false });
        var exprCross = xf(other.layer("Holder"), "ADBE Rotate Z").expression;
        return { dry: dry, namesDry: namesDry, r1: r1, names1: names1, expr: expr, exprError: exprError, r2: r2, names2: names2, r3: r3, names3: names3, r4: r4, names4: names4, r5: r5, shot: shot.name, exprItems: exprItems, r6: r6, exprCross: exprCross, holderLocked: holder.locked };
    };

    SAHAJ_CASES["prj.reverse"] = function () {
        var comp = T.freshComp("PRJ reverse");
        var L = [];
        for (var i = 1; i <= 6; i++) { L.push(T.solid(comp, "L" + i)); }
        // Timeline: L6 L5 L4 L3 L2 L1. Select L6, L4, L2, L1 (indices 1, 3, 5, 6).
        pickLayers(comp, [L[5], L[3], L[1], L[0]]);
        var r1 = T.call("project.reverse", {});
        var names1 = names(comp);
        var sel1 = selectedNames(comp);
        pickLayers(comp, [L[0]]);
        var e1 = T.call("project.reverse", {});
        return { r1: r1, names1: names1, sel1: sel1, e1: e1 };
    };

    SAHAJ_CASES["prj.grab"] = function () {
        var comp = T.freshComp("PRJ grab");
        var a = T.solid(comp, "A");
        var b = T.solid(comp, "B");
        var c = comp.layers.addText("C");
        c.name = "C";
        a.property("ADBE Effect Parade").addProperty("ADBE Fill");
        b.property("ADBE Effect Parade").addProperty("ADBE Fill");
        pickLayers(comp, [a, b, c]);
        deselectProps(comp);
        xf(a, "ADBE Position").selected = true;
        a.property("ADBE Effect Parade").property(1).property("ADBE Fill-0002").selected = true;
        var before = selectedNames(comp);
        var r1 = T.call("project.grab", { layerIds: null });
        var s1 = {
            bPos: xf(b, "ADBE Position").selected, cPos: xf(c, "ADBE Position").selected,
            bFill: b.property("ADBE Effect Parade").property(1).property("ADBE Fill-0002").selected, aPos: xf(a, "ADBE Position").selected
        };
        // By layer ids (a focus group's layers): only B gets the selection.
        pickLayers(comp, [a]);
        deselectProps(comp);
        xf(a, "ADBE Scale").selected = true;
        var r2 = T.call("project.grab", { layerIds: [b.id] });
        var s2 = { bScale: xf(b, "ADBE Scale").selected, cScale: xf(c, "ADBE Scale").selected, sel: selectedNames(comp) };
        return { before: before, r1: r1, s1: s1, r2: r2, s2: s2 };
    };

    SAHAJ_CASES["prj.trash"] = function () {
        var comp = T.freshComp("PRJ trash");
        var b = T.solid(comp, "B");
        var a = T.solid(comp, "A");
        var fx = a.property("ADBE Effect Parade");
        fx.addProperty("ADBE Fill");
        fx.addProperty("ADBE Gaussian Blur 2");
        fx.property(2).enabled = false;
        xf(a, "ADBE Opacity").expression = 'thisComp.layer("B").transform.opacity * 0.5';
        xf(a, "ADBE Rotate Z").expression = "time * 10";
        xf(a, "ADBE Scale").expression = "[50, 50]";
        comp.time = 2;
        pickLayers(comp, [a]);
        var dry = T.call("project.trash", { effects: "disabled", expressions: "linked", bake: true, dryRun: true });
        var fxDry = fx.numProperties;
        var r1 = T.call("project.trash", { effects: "disabled", expressions: "linked", bake: true, dryRun: false });
        var s1 = { fx: fx.numProperties, fx1: fx.property(1).matchName, opExpr: xf(a, "ADBE Opacity").expression, op: T.r(xf(a, "ADBE Opacity").value), rotExpr: xf(a, "ADBE Rotate Z").expression };
        var r2 = T.call("project.trash", { effects: "all", expressions: "all", bake: true, dryRun: false });
        var s2 = { fx: fx.numProperties, rot: T.r(xf(a, "ADBE Rotate Z").value), rotExpr: xf(a, "ADBE Rotate Z").expression, scale: T.r(xf(a, "ADBE Scale").value) };
        var e1 = T.call("project.trash", { effects: "none", expressions: "none", bake: false, dryRun: false });
        return { dry: dry, fxDry: fxDry, r1: r1, s1: s1, r2: r2, s2: s2, e1: e1 };
    };

    // ---- Compositions ----------------------------------------------------------------------------

    SAHAJ_CASES["prj.settings"] = function () {
        var comp = T.freshComp("PRJ settings");
        var a = T.solid(comp, "A");
        var b = T.solid(comp, "B");
        var bp = xf(b, "ADBE Position");
        bp.setValueAtTime(0, [100, 100]);
        bp.setValueAtTime(1, [200, 100]);
        var child = T.solid(comp, "Child");
        child.parent = a;
        var childBefore = pos(child);
        var r1 = T.call("comp.settings", { width: 1080, height: 1080, pixelAspect: 1, frameRate: 25, duration: 5, anchor: [0.5, 0.5], create: false, name: "" });
        var s1 = {
            w: comp.width, h: comp.height, fps: comp.frameRate, dur: T.r(comp.duration), a: pos(a),
            bk: [T.r(bp.keyValue(1)), T.r(bp.keyValue(2))], child: pos(child), childBefore: childBefore, wa: wa(comp)
        };
        var r2 = T.call("comp.settings", { width: 1280, height: 720, pixelAspect: 1, frameRate: 24, duration: 3, anchor: [0.5, 0.5], create: true, name: "New One" });
        var made = app.project.activeItem;
        var s2 = { name: made.name, w: made.width, h: made.height, fps: made.frameRate, dur: T.r(made.duration) };
        var e1 = T.call("comp.settings", { width: 2, height: 1080, pixelAspect: 1, frameRate: 30, duration: 5, anchor: [0.5, 0.5], create: false, name: "" });
        var info = T.call("comp.read", {});
        return { r1: r1, s1: s1, r2: r2, s2: s2, e1: e1, info: info };
    };

    SAHAJ_CASES["prj.crop"] = function () {
        var comp = T.freshComp("PRJ crop");
        var a = T.solid(comp, "A");
        xf(a, "ADBE Position").setValue([300, 300]);
        var b = T.solid(comp, "B");
        xf(b, "ADBE Position").setValue([600, 500]);
        var c = T.solid(comp, "C");
        pickLayers(comp, [a, b]);
        var r = T.call("comp.crop", { padding: 10, even: true, extents: false });
        return { r: r, w: comp.width, h: comp.height, a: pos(a), b: pos(b), c: pos(c) };
    };

    SAHAJ_CASES["prj.decompose"] = function () {
        var comp = T.freshComp("PRJ decompose");
        var inner = app.project.items.addComp("Inner", 400, 300, 1, 5, 30);
        var x = inner.layers.addSolid([1, 0, 0], "X", 100, 100, 1);
        xf(x, "ADBE Position").setValue([100, 100]);
        var y = inner.layers.addSolid([0, 1, 0], "Y", 50, 50, 1);
        y.parent = x;
        y.startTime = 1;
        var P = comp.layers.add(inner);
        P.startTime = 2;
        xf(P, "ADBE Position").setValue([500, 400]);
        xf(P, "ADBE Scale").setValue([200, 200]);
        xf(P, "ADBE Opacity").setValue(50);
        P.property("ADBE Effect Parade").addProperty("ADBE Fill");
        pickLayers(comp, [P]);
        var r = T.call("comp.decompose", { scope: "layer", effects: true, removeComp: true });
        var X = comp.layer("X");
        var Y = comp.layer("Y");
        var nul = comp.layer("Inner (decomposed)");
        if (!X || !Y || !nul) { return { r: r, names: names(comp) }; }
        return {
            r: r, names: names(comp), innerLeft: countComps("Inner"),
            nul: { pos: pos(nul), scale: T.r(xf(nul, "ADBE Scale").value), anchor: T.r(xf(nul, "ADBE Anchor Point").value), opacity: T.r(xf(nul, "ADBE Opacity").value) },
            xParent: X.parent ? X.parent.name : null, yParent: Y.parent ? Y.parent.name : null,
            times: { xStart: T.r(X.startTime), xIn: T.r(X.inPoint), xOut: T.r(X.outPoint), yStart: T.r(Y.startTime), yIn: T.r(Y.inPoint), yOut: T.r(Y.outPoint) },
            xWorld: world(comp, X, 3), yWorld: world(comp, Y, 3),
            xOpacity: T.r(xf(X, "ADBE Opacity").valueAtTime(3, false)), xFx: X.property("ADBE Effect Parade").numProperties, yFx: Y.property("ADBE Effect Parade").numProperties
        };
    };

    SAHAJ_CASES["prj.copy"] = function () {
        var comp = T.freshComp("Main");
        var mid = app.project.items.addComp("Mid", 400, 400, 1, 5, 30);
        var leaf = app.project.items.addComp("Leaf", 200, 200, 1, 5, 30);
        leaf.layers.addSolid([1, 0, 0], "Dot", 50, 50, 1);
        mid.layers.add(leaf);
        mid.layers.add(leaf);
        var t = mid.layers.addText("T");
        t.name = "T";
        xf(t, "ADBE Opacity").expression = 'comp("Leaf").layer("Dot").transform.opacity';
        var cl = comp.layers.add(mid);
        deselectItems();
        comp.selected = true;
        var r1 = T.call("comp.copy", { prefix: "", suffix: "_copy", folder: "Copies", fixExpressions: true, open: false, swapSelected: false });
        var mc = compNamed("Main_copy");
        var midc = compNamed("Mid_copy");
        var s1 = {
            made: [!!mc, !!midc, !!compNamed("Leaf_copy")], leafCopies: countComps("Leaf_copy"),
            mcSrc: mc ? mc.layer(1).source.name : null, midcSrcs: midc ? [midc.layer(2).source.name, midc.layer(3).source.name] : null,
            expr: midc ? xf(midc.layer("T"), "ADBE Opacity").expression : null, origExpr: xf(t, "ADBE Opacity").expression,
            folder: mc ? pathOf(mc) : null, origSrc: cl.source.name
        };
        comp.openInViewer();
        pickLayers(comp, [cl]);
        var r2 = T.call("comp.copy", { prefix: "", suffix: " v2", folder: "", fixExpressions: true, open: false, swapSelected: true });
        var s2 = { src: cl.source.name, leaf: !!compNamed("Leaf v2") };
        return { r1: r1, s1: s1, r2: r2, s2: s2 };
    };

    // ---- Timeline ----------------------------------------------------------------------------------

    SAHAJ_CASES["prj.workarea"] = function () {
        var comp = T.freshComp("PRJ workarea");
        // In point first: After Effects 2025 keeps a layer's length when its in point is set.
        var a = T.solid(comp, "A");
        a.inPoint = 1;
        a.outPoint = 4;
        var b = T.solid(comp, "B");
        b.inPoint = 2;
        b.outPoint = 6;
        var p = xf(b, "ADBE Position");
        p.setValueAtTime(2.5, [0, 0]);
        p.setValueAtTime(5, [100, 100]);
        pickLayers(comp, [a, b]);
        deselectProps(comp);
        var r1 = T.call("timeline.workArea", { to: "layers" });
        var w1 = wa(comp);
        var r2 = T.call("timeline.workArea", { to: "keys" });
        var w2 = wa(comp);
        T.selectKeys(b, p, [1]);
        var r3 = T.call("timeline.workArea", { to: "keys" });
        var w3 = wa(comp);
        var r4 = T.call("timeline.workArea", { to: "comp" });
        var w4 = wa(comp);
        pickLayers(comp, [a]);
        deselectProps(comp);
        var e1 = T.call("timeline.workArea", { to: "keys" });
        return { r1: r1, w1: w1, r2: r2, w2: w2, r3: r3, w3: w3, r4: r4, w4: w4, e1: e1 };
    };

    SAHAJ_CASES["prj.trimcomp"] = function () {
        var outer = T.freshComp("Outer");
        var inner = app.project.items.addComp("Inner", 400, 400, 1, 10, 30);
        var a = inner.layers.addSolid([1, 0, 0], "A", 100, 100, 1);
        var p = xf(a, "ADBE Position");
        p.setValueAtTime(3, [0, 0]);
        p.setValueAtTime(5, [100, 100]);
        T.addCompMarkers(inner, [1, 3.5]);
        var pl = outer.layers.add(inner);
        pl.startTime = 1;
        var trl = outer.layers.add(inner);
        trl.timeRemapEnabled = true;
        var tr = trl.property("ADBE Time Remapping");
        var trBefore = [T.r(tr.keyValue(1)), T.r(tr.keyValue(tr.numKeys))];
        var plBefore = [T.r(pl.startTime), T.r(pl.inPoint), T.r(pl.outPoint)];
        inner.openInViewer();
        inner.workAreaDuration = 4;
        inner.workAreaStart = 2;
        var r = T.call("timeline.trimComp", { to: "workArea" });
        return {
            r: r, dur: T.r(inner.duration), wa: wa(inner), keys: [T.r(p.keyTime(1)), T.r(p.keyTime(2))], aStart: T.r(a.startTime),
            markers: inner.markerProperty.numKeys, marker1: inner.markerProperty.numKeys ? T.r(inner.markerProperty.keyTime(1)) : null,
            plBefore: plBefore, pl: [T.r(pl.startTime), T.r(pl.inPoint), T.r(pl.outPoint)],
            trBefore: trBefore, tr: [T.r(tr.keyValue(1)), T.r(tr.keyValue(tr.numKeys))],
            trKeys: tr.numKeys, trTimes: [T.r(tr.keyTime(1)), T.r(tr.keyTime(tr.numKeys))]
        };
    };

    SAHAJ_CASES["prj.trimcomp.layers"] = function () {
        var comp = T.freshComp("PRJ trim to layers");
        var a = T.solid(comp, "A");
        a.startTime = -1;
        var b = T.solid(comp, "B");
        b.startTime = 5;
        T.addCompMarkers(comp, [2]);
        T.deselectAll(comp);
        var r = T.call("timeline.trimComp", { to: "layers" });
        return { r: r, dur: T.r(comp.duration), a: T.r(a.startTime), b: T.r(b.startTime), marker: T.r(comp.markerProperty.keyTime(1)), wa: wa(comp) };
    };

    SAHAJ_CASES["prj.trimlayers"] = function () {
        var comp = T.freshComp("PRJ trimlayers");
        var a = T.solid(comp, "A");
        var p = xf(a, "ADBE Position");
        p.setValueAtTime(2, [0, 0]);
        p.setValueAtTime(5, [10, 10]);
        xf(a, "ADBE Opacity").setValueAtTime(6, 50);
        var b = T.solid(comp, "B");
        pickLayers(comp, [a, b]);
        var r1 = T.call("timeline.trimLayers", { to: "keys", inPoint: true, outPoint: true });
        var s1 = [T.r(a.inPoint), T.r(a.outPoint), T.r(b.inPoint), T.r(b.outPoint)];
        comp.workAreaDuration = 3;
        comp.workAreaStart = 1;
        pickLayers(comp, [a, b]);
        var r2 = T.call("timeline.trimLayers", { to: "workArea", inPoint: false, outPoint: true });
        var s2 = [T.r(a.inPoint), T.r(a.outPoint), T.r(b.inPoint), T.r(b.outPoint)];
        var e1 = T.call("timeline.trimLayers", { to: "keys", inPoint: false, outPoint: false });
        return { r1: r1, s1: s1, r2: r2, s2: s2, e1: e1 };
    };

    SAHAJ_CASES["prj.step"] = function () {
        var comp = T.freshComp("PRJ step");
        comp.time = 1;
        var r1 = T.call("timeline.step", { frames: 5, target: "playhead" });
        var t1 = T.r(comp.time);
        var r2 = T.call("timeline.step", { frames: -100, target: "playhead" });
        var t2 = T.r(comp.time);
        comp.workAreaDuration = 2;
        comp.workAreaStart = 1;
        var r3 = T.call("timeline.step", { frames: 15, target: "start" });
        var w3 = wa(comp);
        var r4 = T.call("timeline.step", { frames: 30, target: "end" });
        var w4 = wa(comp);
        var r5 = T.call("timeline.step", { frames: 300, target: "workArea" });
        var w5 = wa(comp);
        var r6 = T.call("timeline.step", { frames: -1000, target: "end" });
        var w6 = wa(comp);
        return { r1: r1, t1: t1, r2: r2, t2: t2, r3: r3, w3: w3, r4: r4, w4: w4, r5: r5, w5: w5, r6: r6, w6: w6 };
    };

    // ---- Focus ---------------------------------------------------------------------------------------

    SAHAJ_CASES["prj.focus"] = function () {
        var comp = T.freshComp("PRJ focus");
        var a = T.solid(comp, "A");
        var b = T.solid(comp, "B");
        var c = T.solid(comp, "C");
        var cam = comp.layers.addCamera("Cam", [960, 540]);
        pickLayers(comp, [a]);
        c.locked = true;
        var l1 = T.call("focus.load", {});
        var data = '{"version":1,"groups":[{"id":"g1","name":"Hero","label":9,"comp":' + comp.id + ',"layers":[' + a.id + ']}],"sessions":[]}';
        var changes = [{ id: b.id, enabled: false, shy: true }, { id: c.id, enabled: false, shy: true }, { id: cam.id, shy: true }];
        var r1 = T.call("focus.set", { changes: changes, hideShy: true, select: [a.id, b.id], data: data, label: "Focus" });
        var s1 = { b: [b.enabled, b.shy], c: [c.enabled, c.shy, c.locked], cam: [cam.enabled, cam.shy], a: [a.enabled, a.shy], hide: comp.hideShyLayers, sel: selectedNames(comp) };
        var l2 = T.call("focus.load", {});
        var r2 = T.call("focus.set", { changes: [{ id: a.id, label: 3, locked: true }, { id: 999999 }], hideShy: null, select: null, data: null, label: "Label" });
        var s2 = { aLabel: a.label, aLocked: a.locked };
        var r3 = T.call("focus.set", { changes: [], hideShy: false, select: null, data: "", label: "Unfocus" });
        var l3 = T.call("focus.load", {});
        return { data: data, l1: l1, r1: r1, s1: s1, l2: l2, r2: r2, s2: s2, r3: r3, l3: l3, hide3: comp.hideShyLayers };
    };

    SAHAJ_CASES["prj.errors"] = function () {
        var comp = T.freshComp("PRJ errors");
        T.deselectAll(comp);
        var out = {
            e1: T.call("project.rename", { target: "layers", mode: "pattern", pattern: "[name]", find: "", replace: "", matchCase: false, regex: false, fixExpressions: false, dryRun: false }),
            e2: T.call("project.reverse", {}),
            e3: T.call("project.grab", { layerIds: null }),
            e4: T.call("project.trash", { effects: "all", expressions: "all", bake: false, dryRun: false }),
            e5: T.call("comp.crop", { padding: 0, even: false, extents: false }),
            e6: T.call("comp.decompose", { scope: "layer", effects: false, removeComp: false }),
            e7: T.call("timeline.trimLayers", { to: "keys", inPoint: true, outPoint: true }),
            e9: T.call("comp.settings", { width: 100000, height: 1080, pixelAspect: 1, frameRate: 30, duration: 5, anchor: [0.5, 0.5], create: false, name: "" }),
            e10: T.call("timeline.workArea", { to: "keys" })
        };
        var s = T.solid(comp, "S");
        pickLayers(comp, [s]);
        out.e8 = T.call("project.rename", { target: "layers", mode: "replace", pattern: "", find: "(", replace: "x", matchCase: false, regex: true, fixExpressions: false, dryRun: false });
        out.e11 = T.call("comp.decompose", { scope: "layer", effects: false, removeComp: false });
        return out;
    };
})();
