import 'dart:convert';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'places.dart';
import 'map_art.dart';

const ink = Color(0xff263d4b);
const gold = Color(0xffffcf59);
const sky = Color(0xffcef0f8);
const cream = Color(0xfffffdf4);
const destinations = {
  Place.china: [(Place.jiangsu, Offset(636, 264))],
  Place.jiangsu: [(Place.nanjing, Offset(193, 377))],
  Place.nanjing: [(Place.oldtown, Offset(533, 285))],
  Place.oldtown: [
    (Place.lake, Offset(580, 100)),
    (Place.temple, Offset(503, 301)),
    (Place.gate, Offset(190, 390)),
  ],
};

class AtlasMap extends StatefulWidget {
  const AtlasMap({
    super.key,
    required this.place,
    required this.open,
    required this.controller,
    this.highlight,
  });
  final Place place;
  final ValueChanged<Place> open;
  final TransformationController controller;
  final Place? highlight;
  @override
  State<AtlasMap> createState() => _AtlasMapState();
}

class _AtlasMapState extends State<AtlasMap> {
  Path? region;
  MapArt? art;
  @override
  void initState() {
    super.initState();
    loadRegion();
    if (widget.place != Place.oldtown) {
      MapArt.load(widget.place).then((value) {
        if (mounted) setState(() => art = value);
      });
    }
  }

  Future<void> loadRegion() async {
    final place = widget.place;
    if (place != Place.china && place != Place.jiangsu) return;
    final rings = jsonDecode(
      await rootBundle.loadString('assets/atlas/${place.name}-hit.json'),
    ) as List;
    final shape = Path();
    for (final ring in rings.cast<List>()) {
      shape.addPolygon([
        for (final point in ring.cast<List>())
          Offset((point[0] as num).toDouble(), (point[1] as num).toDouble()),
      ], true);
    }
    if (mounted) region = shape;
  }

  @override
  Widget build(BuildContext context) {
    final place = widget.place;
    return LayoutBuilder(
      builder: (context, c) {
        final w = c.maxWidth, h = c.maxHeight;
        final scale = math.min(w / 774, h / 488);
        final dx = (w - 774 * scale) / 2, dy = (h - 488 * scale) / 2;
        return Stack(
          fit: StackFit.expand,
          children: [
            Positioned.fill(
              child: InteractiveViewer(
                transformationController: widget.controller,
                minScale: 1,
                maxScale: 4,
                child: Stack(
                  children: [
                    Positioned(
                      left: dx,
                      top: dy,
                      width: 774 * scale,
                      height: 488 * scale,
                      child: GestureDetector(
                        excludeFromSemantics: true,
                        onTapUp: (e) {
                          final point = e.localPosition / scale;
                          if (region?.contains(point) ?? false) {
                            widget.open(destinations[place]!.first.$1);
                          } else if (place == Place.nanjing &&
                              const Rect.fromLTWH(
                                325,
                                180,
                                68,
                                65,
                              ).contains(point)) {
                            widget.open(Place.oldtown);
                          } else if (place == Place.oldtown) {
                            const pins = [
                              (Place.lake, Offset(504, 86)),
                              (Place.temple, Offset(485, 270)),
                              (Place.gate, Offset(194, 353)),
                            ];
                            for (final (target, center) in pins) {
                              if ((point - center).distance <= 27) {
                                widget.open(target);
                                break;
                              }
                            }
                          }
                        },
                        child: art == null
                            ? Image.asset(
                                'assets/atlas/${place.name}-map.webp',
                                fit: BoxFit.fill,
                                semanticLabel: '${place.title}地图',
                              )
                            : CustomPaint(painter: AtlasPainter(place, art!)),
                      ),
                    ),
                    if (art != null && place == Place.china)
                      Positioned(
                        right: dx + 8,
                        bottom: dy + 54,
                        child: IgnorePointer(
                          child: Column(
                            children: [
                              Image.asset(
                                'assets/atlas/islands.webp',
                                width: 42 * scale,
                                height: 62 * scale,
                              ),
                              const Text(
                                '南海诸岛',
                                style: TextStyle(fontSize: 10),
                              ),
                            ],
                          ),
                        ),
                      ),
                    if (art != null && place != Place.china)
                      Positioned(
                        top: dy + 6,
                        left: dx + 6,
                        child: Image.asset(
                          'assets/atlas/${place.name}-locator.webp',
                          width: 88 * scale,
                        ),
                      ),
                    for (final f in features[place] ?? const <Feature>[])
                      AlignMarker(
                        x: dx + f.point.dx * scale,
                        y: dy + f.point.dy * scale,
                        width: w,
                        height: h,
                        child: TextButton(
                          onPressed: () =>
                              showMapNote(context, f.title, f.story),
                          style: TextButton.styleFrom(
                            minimumSize: const Size(48, 48),
                            padding: EdgeInsets.zero,
                          ),
                          child: DecoratedBox(
                            decoration: BoxDecoration(
                              color: cream,
                              borderRadius: BorderRadius.circular(14),
                              border: Border.all(
                                color: const Color(0xff9cc6ba),
                              ),
                            ),
                            child: Padding(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 8,
                                vertical: 3,
                              ),
                              child: Text(
                                '${f.title} ⊕',
                                style: const TextStyle(
                                  fontSize: 14,
                                  color: ink,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                    for (final (target, point) in destinations[place]!)
                      AlignMarker(
                        x: dx + point.dx * scale,
                        y: dy + point.dy * scale,
                        width: w,
                        height: h,
                        child: Semantics(
                          button: true,
                          label: '打开${target.title}',
                          child: TextButton(
                            key: ValueKey('pin-${target.name}'),
                            onPressed: () => widget.open(target),
                            style: TextButton.styleFrom(
                              backgroundColor: gold,
                              foregroundColor: ink,
                              minimumSize: const Size(48, 48),
                              padding: const EdgeInsets.symmetric(
                                horizontal: 10,
                              ),
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(15),
                                side: BorderSide(
                                  color: widget.highlight == target
                                      ? Colors.deepOrange
                                      : Colors.white,
                                  width: 2,
                                ),
                              ),
                            ),
                            child: Text(
                              '${target.title} ›',
                              style: const TextStyle(
                                fontSize: 16,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                          ),
                        ),
                      ),
                  ],
                ),
              ),
            ),
            Positioned(
              bottom: 6,
              right: 6,
              child: Material(
                color: cream,
                elevation: 1,
                shape: const StadiumBorder(),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    for (final (icon, factor, tip) in [
                      (Icons.remove, 1 / 1.5, '缩小地图'),
                      (Icons.add, 1.5, '放大地图'),
                    ])
                      IconButton(
                        tooltip: tip,
                        icon: Icon(icon),
                        onPressed: () {
                          final ctl = widget.controller;
                          final current = ctl.value.getMaxScaleOnAxis();
                          final next = (current * factor).clamp(1.0, 4.0);
                          final center = ctl.toScene(Offset(w / 2, h / 2));
                          final matrix = Matrix4.diagonal3Values(next, next, 1);
                          matrix.setTranslationRaw(
                            (w / 2 - center.dx * next).clamp(
                              w * (1 - next),
                              0.0,
                            ),
                            (h / 2 - center.dy * next).clamp(
                              h * (1 - next),
                              0.0,
                            ),
                            0,
                          );
                          ctl.value = matrix;
                        },
                      ),
                  ],
                ),
              ),
            ),
            ValueListenableBuilder(
              valueListenable: widget.controller,
              builder: (context, matrix, _) {
                if (matrix.getMaxScaleOnAxis() < 1.01) {
                  return const SizedBox.shrink();
                }
                return Positioned(
                  left: 8,
                  bottom: 6,
                  child: FilledButton.tonalIcon(
                    onPressed: () =>
                        widget.controller.value = Matrix4.identity(),
                    icon: const Icon(Icons.zoom_out_map),
                    label: const Text('看全图'),
                  ),
                );
              },
            ),
          ],
        );
      },
    );
  }
}

class AlignMarker extends StatelessWidget {
  const AlignMarker({
    super.key,
    required this.x,
    required this.y,
    required this.width,
    required this.height,
    required this.child,
  });
  final double x, y, width, height;
  final Widget child;
  @override
  Widget build(BuildContext context) => Positioned(
    left: x.clamp(55.0, math.max(55.0, width - 55)),
    top: y.clamp(25.0, math.max(25.0, height - 25)),
    child: FractionalTranslation(
      translation: const Offset(-.5, -.5),
      child: child,
    ),
  );
}
