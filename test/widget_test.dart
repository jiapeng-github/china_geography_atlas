import 'package:china_geography_atlas/atlas_library.dart';
import 'package:china_geography_atlas/main.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

Future<void> home(WidgetTester t, [Size size = const Size(1280, 800)]) async {
  t.view.devicePixelRatio = 1;
  t.view.physicalSize = size;
  addTearDown(t.view.reset);
  await t.pumpWidget(const ChinaGeographyAtlas());
  await t.pumpAndSettle();
}

void main() {
  testWidgets('Home layers, zoom and reset share one map viewport', (t) async {
    await home(t);
    await t.tap(find.byTooltip('放大地图'));
    await t.pump();
    final map = t
        .widget<InteractiveViewer>(find.byKey(const ValueKey('home-map')))
        .transformationController!;
    expect(map.value.getMaxScaleOnAxis(), greaterThan(1));
    await t.tap(find.text('行政区划'));
    await t.pumpAndSettle();
    expect(map.value.getMaxScaleOnAxis(), 1);
    expect(find.text('点击省份，查看行政区划'), findsOneWidget);
    await t.tap(find.text('河流山脉'));
    await t.pumpAndSettle();
    expect(find.text('喜马拉雅山脉'), findsOneWidget);
    await t.tap(find.byTooltip('放大地图'));
    await t.tap(find.byTooltip('恢复全国视野'));
    expect(map.value.getMaxScaleOnAxis(), 1);
    expect(t.takeException(), isNull);
  });

  testWidgets('Search opens Nanjing, bookmarks and footprints reopen it', (
    t,
  ) async {
    await home(t);
    await t.tap(find.text('搜索山川、河流或城市'));
    await t.pumpAndSettle();
    await t.enterText(find.byType(TextField), '南京');
    await t.pumpAndSettle();
    await t.tap(find.byTooltip('收藏南京市'));
    await t.pumpAndSettle();
    await t.tap(find.text('南京市'));
    await t.pumpAndSettle();
    expect(find.text('南京有哪些区？'), findsOneWidget);
    await t.tap(find.byTooltip('返回探索首页'));
    await t.pumpAndSettle();
    expect(find.text('继续探索'), findsOneWidget);
    for (final label in ['我的收藏', '我的足迹']) {
      await t.tap(label == '我的收藏' ? find.byTooltip(label) : find.text(label));
      await t.pumpAndSettle();
      expect(
        find.descendant(of: find.byType(Dialog), matching: find.text('南京市')),
        findsOneWidget,
      );
      await t.tap(find.byTooltip('关闭'));
      await t.pumpAndSettle();
    }
    expect(t.takeException(), isNull);
  });

  testWidgets('Compact home retains navigation and readable discovery cards', (
    t,
  ) async {
    await home(t, const Size(415, 750));
    await t.ensureVisible(find.text('走进青藏高原'));
    expect(find.text('走进青藏高原'), findsOneWidget);
    await t.tap(find.byTooltip('更多栏目'));
    await t.pumpAndSettle();
    await t.tap(find.text('地理专题'));
    await t.pumpAndSettle();
    expect(find.byType(Dialog), findsOneWidget);
    expect(t.takeException(), isNull);
  });

  test(
    'Journal restores ordered entries and filters stale module ids',
    () async {
      TestWidgetsFlutterBinding.ensureInitialized();
      const channel = MethodChannel('familyatlas/library');
      final messenger =
          TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
      var state = <String, dynamic>{
        'recent': ['obsolete', regions.key],
        'saved': [plateau.key],
      };
      messenger.setMockMethodCallHandler(channel, (call) async {
        if (call.method == 'read') return state;
        state = Map<String, dynamic>.from(call.arguments as Map);
        return null;
      });
      addTearDown(() => messenger.setMockMethodCallHandler(channel, null));
      final j = AtlasJournal();
      await j.restore();
      expect(j.recent.single, regions);
      await j.record(plateau);
      await j.record(plateau);
      await j.toggle(plateau);
      final restored = AtlasJournal();
      await restored.restore();
      expect(restored.recent, [plateau, regions]);
      expect(restored.saved, isEmpty);
    },
  );
}
