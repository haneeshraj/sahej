/* Connect Layers, Follow Path and Parent to Null cases. See tests/ae/expect.mjs. */
(function () {
    var T = SahajT;

    function xf(l, m) {
        return l.property("ADBE Transform Group").property(m);
    }

    function pick(comp, layers) {
        T.deselectAll(comp);
        for (var i = 0; i < layers.length; i++) { layers[i].selected = true; }
    }

    function box(comp, name, pos) {
        var l = comp.layers.addSolid([0.9, 0.3, 0.2], name, 40, 40, 1);
        xf(l, "ADBE Position").setValue(pos);
        return comp.layer(name);
    }

    function probeLayer(comp) {
        var p = comp.layers.addNull();
        p.name = "Probe";
        p.property("ADBE Effect Parade").addProperty("ADBE Point Control");
        return comp.layer("Probe");
    }

    /** Evaluate an expression that returns a point, at time t, on the probe. */
    function point(comp, expr, t) {
        var prop = comp.layer("Probe").property("ADBE Effect Parade").property(1).property(1);
        prop.expression = expr;
        var v = prop.valueAtTime(t, false);
        return [T.r(v[0]), T.r(v[1])];
    }

    /** Where a layer's anchor point is in the composition at time t. */
    function anchorAt(comp, name, t) {
        return point(comp, 'var L = thisComp.layer("' + name + '"); L.toComp(L.anchorPoint)', t);
    }

    /** A path's points in the composition at time t. */
    function pathInComp(comp, layer, path, t) {
        var v = path.valueAtTime(t, false).vertices;
        var o = [];
        for (var i = 0; i < v.length; i++) { o.push(point(comp, 'thisComp.layer("' + layer + '").toComp([' + v[i][0] + ", " + v[i][1] + ", 0])", t)); }
        return o;
    }

    function connectionPaths(comp) {
        var l = comp.layer("Connection");
        var g = l.property("ADBE Root Vectors Group").property(1).property("ADBE Vectors Group");
        var o = [];
        for (var i = 1; i <= g.numProperties; i++) {
            var it = g.property(i);
            if (it.matchName === "ADBE Vector Shape - Group") { o.push(it.property("ADBE Vector Shape")); }
        }
        return o;
    }

    SAHAJ_CASES["rg.connect"] = function () {
        var comp = T.freshComp("Connect");
        probeLayer(comp);
        var a = box(comp, "A", [300, 300]);
        var b = box(comp, "B", [900, 200]);
        var c = box(comp, "C", [700, 800]);
        // Picked in the order B, A, C.
        T.deselectAll(comp);
        comp.layer("B").selected = true;
        comp.layer("A").selected = true;
        comp.layer("C").selected = true;
        var chain = T.call("connect.create", { mode: "chain", curved: false, closed: false, width: 6, color: [0, 1, 0], trim: true });
        var paths = connectionPaths(comp);
        var line = pathInComp(comp, "Connection", paths[0], 0);
        var order = [];
        for (var i = 1; i <= comp.numLayers; i++) { order.push(comp.layer(i).name); }
        var contents = [];
        var g = comp.layer("Connection").property("ADBE Root Vectors Group").property(1).property("ADBE Vectors Group");
        for (var k = 1; k <= g.numProperties; k++) { contents.push(g.property(k).matchName); }
        var stroke = g.property("ADBE Vector Graphic - Stroke");
        var style = [T.r(stroke.property("ADBE Vector Stroke Width").value), T.r(stroke.property("ADBE Vector Stroke Color").value)];
        // It follows: move A.
        xf(comp.layer("A"), "ADBE Position").setValue([350, 420]);
        var moved = pathInComp(comp, "Connection", connectionPaths(comp)[0], 0);
        comp.layer("Connection").name = "Chain";
        // A closed curve, and a hub.
        pick(comp, [comp.layer("A"), comp.layer("B"), comp.layer("C")]);
        var curve = T.call("connect.create", { mode: "chain", curved: true, closed: true, width: 4, color: [1, 1, 1], trim: false });
        var cp = connectionPaths(comp)[0].valueAtTime(0, false);
        var curveShape = { closed: cp.closed, outT: T.r(cp.outTangents), inT: T.r(cp.inTangents) };
        comp.layer("Connection").name = "Curve";
        pick(comp, [comp.layer("A"), comp.layer("B"), comp.layer("C")]);
        var hub = T.call("connect.create", { mode: "hub", curved: false, closed: false, width: 4, color: [1, 1, 1], trim: false });
        var spokes = connectionPaths(comp);
        var hubLines = [pathInComp(comp, "Connection", spokes[0], 0), pathInComp(comp, "Connection", spokes[1], 0)];
        // Two layers with the same name cannot be told apart.
        box(comp, "A", [100, 100]);
        pick(comp, [comp.layer(1), comp.layer("B")]);
        var e1 = T.call("connect.create", { mode: "chain", curved: false, closed: false, width: 4, color: [1, 1, 1], trim: false });
        return {
            chain: chain, line: line, order: order, contents: contents, style: style, moved: moved, curve: curve, curveShape: curveShape,
            hub: hub, spokes: spokes.length, hubLines: hubLines, e1: e1
        };
    };

    /** A shape layer "Road" with group "Group 1" holding the open path "Path 1" and a stroke. */
    function road(comp, verts, groupRot) {
        var l = comp.layers.addShape();
        l.name = "Road";
        l.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
        l = comp.layer("Road");
        var grp = l.property("ADBE Root Vectors Group").property(1);
        grp.name = "Group 1";
        grp.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Group");
        grp = comp.layer("Road").property("ADBE Root Vectors Group").property("Group 1");
        var s = new Shape();
        s.vertices = verts;
        s.closed = false;
        grp.property("ADBE Vectors Group").property(1).property("ADBE Vector Shape").setValue(s);
        grp.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Stroke");
        grp = comp.layer("Road").property("ADBE Root Vectors Group").property("Group 1");
        grp.property("ADBE Vector Transform Group").property("ADBE Vector Rotation").setValue(groupRot);
        grp.property("ADBE Vector Transform Group").property("ADBE Vector Position").setValue([30, -20]);
        xf(comp.layer("Road"), "ADBE Position").setValue([800, 500]);
        xf(comp.layer("Road"), "ADBE Rotate Z").setValue(15);
        return comp.layer("Road");
    }

    SAHAJ_CASES["rg.follow"] = function () {
        var comp = T.freshComp("Follow");
        probeLayer(comp);
        comp.workAreaStart = 1;
        comp.workAreaDuration = 4;
        road(comp, [[-300, 0], [0, -150], [300, 0]], 10);
        var car = box(comp, "Car", [100, 100]);
        var holder = comp.layers.addNull();
        holder.name = "Holder";
        xf(holder, "ADBE Position").setValue([200, 700]);
        xf(holder, "ADBE Rotate Z").setValue(-30);
        var bus = box(comp, "Bus", [50, 50]);
        bus = comp.layer("Bus");
        bus.parent = comp.layer("Holder");
        xf(comp.layer("Bus"), "ADBE Position").dimensionsSeparated = true;
        xf(comp.layer("Car"), "ADBE Rotate Z").setValue(5);
        // The followers first, the path layer last.
        T.deselectAll(comp);
        comp.layer("Car").selected = true;
        comp.layer("Bus").selected = true;
        comp.layer("Road").selected = true;
        var res = T.call("followPath.create", { orient: true });
        // Ends of the open path in the composition, through the group (After Effects' own toComp).
        var g = 'thisComp.layer("Road").content("Group 1")';
        var ends = [];
        for (var e = 0; e < 2; e++) {
            ends.push(point(comp, 'var p = ' + g + '.content("Path 1").path.points()[' + (e * 2) + ']; var tr = ' + g + '.transform;' +
                ' var r = tr.rotation * Math.PI / 180; var q = [p[0] * Math.cos(r) - p[1] * Math.sin(r) + tr.position[0], p[0] * Math.sin(r) + p[1] * Math.cos(r) + tr.position[1]];' +
                ' thisComp.layer("Road").toComp(q)', 0));
        }
        var at = {
            car: [anchorAt(comp, "Car", 1), anchorAt(comp, "Car", 5)],
            bus: [anchorAt(comp, "Bus", 1), anchorAt(comp, "Bus", 5)],
            mid: [anchorAt(comp, "Car", 3), anchorAt(comp, "Bus", 3)]
        };
        var slider = comp.layer("Car").property("ADBE Effect Parade").property("Follow Path").property(1);
        var keys = T.dumpKeys(slider);
        var exprs = {
            car: xf(comp.layer("Car"), "ADBE Position").expression.split("\n")[0],
            busX: xf(comp.layer("Bus"), "ADBE Position_0").expression !== "",
            busY: xf(comp.layer("Bus"), "ADBE Position_1").expression !== "",
            rot: xf(comp.layer("Car"), "ADBE Rotate Z").expression.split("\n")[0]
        };
        // Orientation at the start: the first segment's direction plus the layer's own 5 degrees.
        var rotStart = T.r(xf(comp.layer("Car"), "ADBE Rotate Z").valueAtTime(1, false));
        var dir = point(comp, 'var a = ' + g + '.content("Path 1").path.points()[0], b = ' + g + '.content("Path 1").path.points()[1];' +
            ' var r = (' + g + '.transform.rotation + thisLayer.rotation * 0) * Math.PI / 180; [Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI, 0]', 0);
        var samples = T.sample(xf(comp.layer("Car"), "ADBE Position"), [1, 2, 2.5, 3.7]);
        // Release: the same motion as keyframes, the rig gone.
        T.deselectAll(comp);
        comp.layer("Car").selected = true;
        var rel = T.call("followPath.release", {});
        var afterRel = {
            samples: T.sample(xf(comp.layer("Car"), "ADBE Position"), [1, 2, 2.5, 3.7]),
            expr: xf(comp.layer("Car"), "ADBE Position").expression,
            rotExpr: xf(comp.layer("Car"), "ADBE Rotate Z").expression,
            effects: comp.layer("Car").property("ADBE Effect Parade").numProperties,
            keys: xf(comp.layer("Car"), "ADBE Position").numKeys
        };
        pick(comp, [comp.layer("Road")]);
        var e1 = T.call("followPath.create", { orient: false });
        pick(comp, [comp.layer("Probe")]);
        var e2 = T.call("followPath.create", { orient: false });
        return { res: res, ends: ends, at: at, keys: keys, exprs: exprs, rotStart: rotStart, dir: dir, samples: samples, rel: rel, afterRel: afterRel, e1: e1, e2: e2 };
    };

    SAHAJ_CASES["rg.null"] = function () {
        var comp = T.freshComp("Null");
        probeLayer(comp);
        var a = comp.layers.addSolid([1, 0, 0], "A", 200, 200, 1);
        xf(a, "ADBE Position").setValue([300, 300]);
        var b = comp.layers.addSolid([0, 1, 0], "B", 200, 200, 1);
        xf(b, "ADBE Position").setValue([900, 600]);
        a = comp.layer("A");
        b = comp.layer("B");
        a.inPoint = 1;
        a.outPoint = 9;
        b.inPoint = 2;
        b.outPoint = 7;
        a = comp.layer("A");
        b = comp.layer("B");
        var spans = [[T.r(a.inPoint), T.r(a.outPoint)], [T.r(b.inPoint), T.r(b.outPoint)]];
        var before = [anchorAt(comp, "A", 2), anchorAt(comp, "B", 2)];
        comp.time = 2;
        pick(comp, [comp.layer("B"), comp.layer("A")]);
        var res = T.call("nullFromSelection.create", { at: "center" });
        var n = comp.layer("Control");
        var made = {
            pos: T.r(xf(n, "ADBE Position").value), parents: [comp.layer("A").parent ? comp.layer("A").parent.name : null, comp.layer("B").parent ? comp.layer("B").parent.name : null],
            after: [anchorAt(comp, "A", 2), anchorAt(comp, "B", 2)], index: n.index, inOut: [T.r(n.inPoint), T.r(n.outPoint)], selected: n.selected, isNull: n.nullLayer
        };
        // Under a shared parent: the null goes under it too.
        var p = comp.layers.addNull();
        p.name = "Rig";
        xf(p, "ADBE Position").setValue([1200, 300]);
        xf(p, "ADBE Rotate Z").setValue(30);
        var c = comp.layers.addSolid([0, 0, 1], "C", 100, 100, 1);
        var d = comp.layers.addSolid([1, 1, 0], "D", 100, 100, 1);
        comp.layer("C").parent = comp.layer("Rig");
        comp.layer("D").parent = comp.layer("Rig");
        xf(comp.layer("C"), "ADBE Position").setValue([100, 50]);
        xf(comp.layer("D"), "ADBE Position").setValue([-80, 200]);
        var before2 = [anchorAt(comp, "C", 2), anchorAt(comp, "D", 2)];
        pick(comp, [comp.layer("C"), comp.layer("D")]);
        var res2 = T.call("nullFromSelection.create", { at: "first" });
        var n2 = comp.layer("Control 2");
        var shared = {
            parent: n2.parent ? n2.parent.name : null, kids: [comp.layer("C").parent.name, comp.layer("D").parent.name],
            after: [anchorAt(comp, "C", 2), anchorAt(comp, "D", 2)], at: anchorAt(comp, "Control 2", 2)
        };
        pick(comp, []);
        var e1 = T.call("nullFromSelection.create", { at: "center" });
        return { spans: spans, before: before, res: res, made: made, before2: before2, res2: res2, shared: shared, e1: e1 };
    };
})();
