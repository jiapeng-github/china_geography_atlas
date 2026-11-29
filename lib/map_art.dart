import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'places.dart';

class MapArt {
  MapArt(this.regions, this.rivers, this.anchor);
  final List<(String, Path)> regions;
  final List<Path> rivers;
  final Offset anchor;
  static final _cache = <Place, Future<MapArt>>{};
  static Future<MapArt> load(Place p) => _cache.putIfAbsent(p, () async {
    final data = jsonDecode(
      await rootBundle.loadString('assets/atlas/${p.name}-vectors.json'),
    );
    Path trace(List points, {bool closed = false}) {
      final path = Path()..moveTo(points[0].toDouble(), points[1].toDouble());
      for (var i = 2; i < points.length; i += 2) {
        path.lineTo(points[i].toDouble(), points[i + 1].toDouble());
      }
      if (closed) path.close();
      return path;
    }

    final regions = <(String, Path)>[];
    for (final row in data['regions']) {
      final polygon = Path();
      for (final ring in row['rings']) {
        polygon.addPath(trace(ring, closed: true), Offset.zero);
      }
      regions.add((row['name'] as String, polygon));
    }
    return MapArt(regions, [
      for (final line in data['rivers']) trace(line),
    ], Offset(data['anchor'][0].toDouble(), data['anchor'][1].toDouble()));
  });
}

class AtlasPainter extends CustomPainter {
  AtlasPainter(this.place, this.art);
  final Place place;
  final MapArt art;
  static const land = [
    Color(0xffa8cf9b),
    Color(0xffeccd8f),
    Color(0xffa1cfc3),
    Color(0xffe8b99e),
    Color(0xffc5bbd6),
  ];
  @override
  void paint(Canvas c, Size size) {
    c.save();
    c.scale(size.width / 774, size.height / 488);
    final brush = Paint()
      ..strokeJoin = StrokeJoin.round
      ..strokeCap = StrokeCap.round;
    for (var x = 12; x < 774; x += 32) {
      for (var y = 8; y < 488; y += 32) {
        c.drawCircle(
          Offset(x.toDouble(), y.toDouble()),
          .8,
          brush..color = const Color(0xffb1d9de),
        );
      }
    }
    c.save();
    c.translate(0, 3.2);
    for (final (_, p) in art.regions) {
      c.drawPath(p, brush..color = const Color(0xff8aada2));
    }
    c.restore();
    for (var i = 0; i < art.regions.length; i++) {
      final (name, path) = art.regions[i];
      final selected =
          (place == Place.china && name == '江苏省') ||
          (place == Place.jiangsu && name == '南京市');
      c.drawPath(
        path,
        brush
          ..style = PaintingStyle.fill
          ..color = (selected
              ? const Color(0xfffa995f)
              : land[i % land.length]),
      );
      c.drawPath(
        path,
        brush
          ..style = PaintingStyle.stroke
          ..strokeWidth = .8
          ..color = const Color(0xfff9efcf),
      );
    }
    for (final path in art.rivers) {
      c.drawPath(
        path,
        brush
          ..style = PaintingStyle.stroke
          ..strokeWidth = 3.4
          ..color = const Color(0xffeaf5db),
      );
      c.drawPath(
        path,
        brush
          ..strokeWidth = 1.9
          ..color = const Color(0xff418cac),
      );
    }
    final end = switch (place) {
      Place.china => const Offset(631, 257),
      Place.jiangsu => const Offset(195, 372),
      _ => const Offset(532, 278),
    };
    c.drawLine(
      art.anchor,
      end,
      brush
        ..strokeWidth = 1.4
        ..color = const Color(0xffad6741),
    );
    c.drawCircle(
      art.anchor,
      6,
      brush
        ..style = PaintingStyle.fill
        ..color = Colors.white,
    );
    c.drawCircle(art.anchor, 4, brush..color = const Color(0xffc26533));
    c.restore();
  }

  @override
  bool shouldRepaint(AtlasPainter old) => old.art != art || old.place != place;
}

typedef Feature = ({String title, Offset point, String story});
const features = <Place, List<Feature>>{
  Place.china: [
    (
      title: '青藏高原',
      point: Offset(253, 304),
      story: '高原是一大片海拔很高的陆地。长江从青藏高原出发，往低处流，一路向东。',
    ),
    (title: '黄河', point: Offset(406, 198), story: '黄河在北方的大地上拐了一个大弯，最后流进渤海。'),
    (
      title: '长江',
      point: Offset(408, 293),
      story: '从高原到平原，长江一路经过许多城市。南京就在它的下游。',
    ),
  ],
  Place.jiangsu: [
    (
      title: '京杭大运河',
      point: Offset(294, 199),
      story: '人们开挖、连接河道，让船能从南方一路向北。大运河在江苏和长江相遇。',
    ),
    (
      title: '黄海',
      point: Offset(567, 147),
      story: '江苏的东边是黄海。沿海岸走，脚下的陆地和辽阔的海水在这里相接。',
    ),
    (
      title: '太湖',
      point: Offset(456, 423),
      story: '太湖是淡水湖。你可以把它和东边的黄海放在一起看：湖嵌在陆地里，海连向更远的海洋。',
    ),
  ],
  Place.nanjing: [
    (
      title: '长江',
      point: Offset(278, 139),
      story: '长江穿过南京，两岸都是南京的城区。桥梁把两岸的生活连在一起。',
    ),
    (
      title: '钟山',
      point: Offset(480, 153),
      story: '钟山也叫紫金山。它在南京老城以东，从山上可以望向城市。',
    ),
    (
      title: '玄武湖',
      point: Offset(296, 246),
      story: '玄武湖在老城北边，湖西岸挨着城墙。进入老城地图，就可以近看湖里的洲。',
    ),
  ],
};
void showMapNote(BuildContext context, String title, String message) {
  showModalBottomSheet<void>(
    context: context,
    useSafeArea: true,
    showDragHandle: true,
    backgroundColor: const Color(0xfffffdf4),
    constraints: const BoxConstraints(maxWidth: 560),
    builder: (ctx) => SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(28, 0, 28, 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            title,
            style: Theme.of(ctx).textTheme.headlineMedium
                ?.copyWith(fontWeight: FontWeight.bold),
          ),
          const SizedBox(height: 12),
          Text(message, style: const TextStyle(fontSize: 21, height: 1.6)),
          const SizedBox(height: 18),
          Align(
            alignment: Alignment.centerRight,
            child: FilledButton(
              onPressed: () => Navigator.pop(ctx),
              child: const Text('继续看图'),
            ),
          ),
        ],
      ),
    ),
  );
}
