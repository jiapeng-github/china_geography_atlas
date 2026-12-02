import 'dart:convert';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

const provinceNames = [
  '北京市',
  '天津市',
  '河北省',
  '山西省',
  '内蒙古自治区',
  '辽宁省',
  '吉林省',
  '黑龙江省',
  '上海市',
  '江苏省',
  '浙江省',
  '安徽省',
  '福建省',
  '江西省',
  '山东省',
  '河南省',
  '湖北省',
  '湖南省',
  '广东省',
  '广西壮族自治区',
  '海南省',
  '重庆市',
  '四川省',
  '贵州省',
  '云南省',
  '西藏自治区',
  '陕西省',
  '甘肃省',
  '青海省',
  '宁夏回族自治区',
  '新疆维吾尔自治区',
  '台湾省',
  '香港特别行政区',
  '澳门特别行政区',
];

const jiangsuCityNames = [
  '南京市',
  '无锡市',
  '徐州市',
  '常州市',
  '苏州市',
  '南通市',
  '连云港市',
  '淮安市',
  '盐城市',
  '扬州市',
  '镇江市',
  '泰州市',
  '宿迁市',
];

const nanjingDistrictNames = [
  '玄武区',
  '秦淮区',
  '建邺区',
  '鼓楼区',
  '浦口区',
  '栖霞区',
  '雨花台区',
  '江宁区',
  '六合区',
  '溧水区',
  '高淳区',
];

String shortRegionName(String name) =>
    name.replaceFirst(RegExp(r'(壮族自治区|维吾尔自治区|回族自治区|自治区|特别行政区|省|市|区)$'), '');

enum MapExtent {
  china('china', '全国', provinceNames, '省级行政区'),
  jiangsu('jiangsu', '江苏省', jiangsuCityNames, '设区市'),
  nanjing('nanjing', '南京市', nanjingDistrictNames, '市辖区');

  const MapExtent(this.file, this.title, this.names, this.regionType);
  final String file, title, regionType;
  final List<String> names;
}

class _Region {
  const _Region(this.name, this.shape, this.center);
  final String name;
  final Path shape;
  final Offset center;
}

class _BoundaryMap {
  _BoundaryMap(this.regions, this.bounds);
  final List<_Region> regions;
  final Rect bounds;
  static final _maps = <MapExtent, Future<_BoundaryMap>>{};

  static Future<_BoundaryMap> load(MapExtent extent) => _maps.putIfAbsent(
    extent,
    () async {
      final source = await rootBundle.load(
        'assets/atlas/${extent.file}-vectors.json',
      );
      final data = jsonDecode(
        utf8.decode(
          source.buffer.asUint8List(source.offsetInBytes, source.lengthInBytes),
        ),
      ) as Map<String, dynamic>;
      final regions = <_Region>[];
      Rect? bounds;
      for (final region in data['regions'] as List) {
        final shape = Path()..fillType = PathFillType.evenOdd;
        Rect mainBounds = Rect.zero;
        for (final ring in region['rings'] as List) {
          final points = <Offset>[
            for (int i = 0; i < ring.length; i += 2)
              Offset(
                (ring[i] as num).toDouble(),
                (ring[i + 1] as num).toDouble(),
              ),
          ];
          final polygon = Path()..addPolygon(points, true);
          shape.addPath(polygon, Offset.zero);
          final box = polygon.getBounds();
          if (box.width * box.height > mainBounds.width * mainBounds.height) {
            mainBounds = box;
          }
        }
        final box = shape.getBounds();
        bounds = bounds?.expandToInclude(box) ?? box;
        var center = mainBounds.center;
        // A concave region's bounding-box centre can fall in a neighbour.
        if (!shape.contains(center)) {
          double nearest = double.infinity;
          for (int x = 1; x < 15; x++) {
            for (int y = 1; y < 15; y++) {
              final candidate = Offset(
                mainBounds.left + x * mainBounds.width / 15,
                mainBounds.top + y * mainBounds.height / 15,
              );
              final d = (candidate - mainBounds.center).distanceSquared;
              if (d < nearest && shape.contains(candidate)) {
                nearest = d;
                center = candidate;
              }
            }
          }
        }
        regions.add(_Region(region['name'] as String, shape, center));
      }
      return _BoundaryMap(regions, bounds!);
    },
  );
}

class ChinaMapPreview extends StatelessWidget {
  const ChinaMapPreview({super.key, required this.onSelect});
  final ValueChanged<String> onSelect;

  @override
  Widget build(BuildContext context) =>
      RegionMap(extent: MapExtent.china, onSelect: onSelect);
}

class RegionMap extends StatelessWidget {
  const RegionMap({
    super.key,
    required this.extent,
    required this.onSelect,
    this.selected,
  });
  final MapExtent extent;
  final ValueChanged<String> onSelect;
  final String? selected;

  @override
  Widget build(BuildContext context) => FutureBuilder<_BoundaryMap>(
    key: ValueKey(extent),
    future: _BoundaryMap.load(extent),
    builder: (context, snap) {
      if (snap.hasError) return const Center(child: Text('地图数据读取失败'));
      final map = snap.data;
      if (map == null) return const Center(child: CircularProgressIndicator());
      return LayoutBuilder(
        builder: (context, constraints) {
          final size = constraints.biggest;
          final margin = math.min(24.0, size.shortestSide * .05);
          final scale = math.min(
            (size.width - margin * 2) / map.bounds.width,
            (size.height - margin * 2) / map.bounds.height,
          );
          if (scale <= 0) return const SizedBox.shrink();
          final origin = size.center(Offset.zero) - map.bounds.center * scale;
          return Stack(
            fit: StackFit.expand,
            children: [
              Semantics(
                image: true,
                label: '${extent.title}行政区划图',
                child: GestureDetector(
                  excludeFromSemantics: true,
                  behavior: HitTestBehavior.opaque,
                  onTapUp: (event) {
                    final point = (event.localPosition - origin) / scale;
                    for (final region in map.regions.reversed) {
                      if (region.name.isNotEmpty &&
                          region.shape.contains(point)) {
                        onSelect(region.name);
                        return;
                      }
                    }
                  },
                  child: CustomPaint(
                    painter: _BoundaryPainter(map, selected, scale, origin),
                  ),
                ),
              ),
              if (extent == MapExtent.china && size.height > 150)
                Positioned(
                  right: margin / 2,
                  bottom: margin / 2,
                  child: IgnorePointer(
                    child: DecoratedBox(
                      decoration: BoxDecoration(
                        color: const Color(0xfffffcf2),
                        border: Border.all(color: const Color(0xffa8c8b9)),
                        borderRadius: BorderRadius.circular(6),
                      ),
                      child: Padding(
                        padding: const EdgeInsets.all(3),
                        child: Column(
                          children: [
                            Image.asset(
                              'assets/atlas/islands.webp',
                              height: (size.height * .13).clamp(30.0, 76.0),
                              excludeFromSemantics: true,
                            ),
                            const Text(
                              '南海诸岛',
                              style: TextStyle(
                                color: Color(0xff31544c),
                                fontSize: 10,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
            ],
          );
        },
      );
    },
  );
}

class _BoundaryPainter extends CustomPainter {
  const _BoundaryPainter(this.map, this.selected, this.scale, this.origin);
  final _BoundaryMap map;
  final String? selected;
  final double scale;
  final Offset origin;

  static const land = [
    Color(0xffaacd9b),
    Color(0xffe9c995),
    Color(0xffb3d6c8),
    Color(0xffdcb39b),
    Color(0xffbcbcd4),
    Color(0xffd4d99d),
    Color(0xffabd2d3),
    Color(0xffe6c3b8),
  ];

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()..strokeJoin = StrokeJoin.round;
    canvas.save();
    canvas.translate(origin.dx, origin.dy);
    canvas.scale(scale);
    for (int i = 0; i < map.regions.length; i++) {
      final region = map.regions[i];
      final chosen = region.name == selected;
      canvas.drawPath(
        region.shape,
        paint
          ..style = PaintingStyle.fill
          ..color = region.name.isEmpty
              ? const Color(0xff649d96)
              : chosen
              ? const Color(0xffe5a552)
              : land[i % land.length],
      );
      if (region.name.isNotEmpty) {
        canvas.drawPath(
          region.shape,
          paint
            ..style = PaintingStyle.stroke
            ..strokeWidth = (chosen ? 1.8 : .9) / scale
            ..color = chosen
                ? const Color(0xff8b612e)
                : const Color(0xfff9fbef),
        );
      }
    }
    canvas.restore();

    final used = <Rect>[];
    for (final r in [
      ...map.regions.where((r) => r.name == selected),
      ...map.regions.where((r) => r.name != selected && r.name.isNotEmpty),
    ]) {
      final pos = r.center * scale + origin;
      final text = TextPainter(
        textDirection: TextDirection.ltr,
        text: TextSpan(
          text: shortRegionName(r.name),
          style: TextStyle(
            color: const Color(0xff24473d),
            fontWeight: FontWeight.w600,
            fontSize: (11.5 * scale).clamp(9.0, 17.0),
            shadows: const [Shadow(color: Color(0xfffffff4), blurRadius: 3)],
          ),
        ),
      )..layout();
      final rect = Rect.fromCenter(
        center: pos,
        width: text.width + 3,
        height: text.height,
      );
      if (!used.any((other) => other.overlaps(rect))) {
        text.paint(canvas, pos - Offset(text.width / 2, text.height / 2));
        used.add(rect);
      }
      text.dispose();
    }
  }

  @override
  bool shouldRepaint(_BoundaryPainter old) =>
      old.map != map ||
      old.selected != selected ||
      old.scale != scale ||
      old.origin != origin;
}
