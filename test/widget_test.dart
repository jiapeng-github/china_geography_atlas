import 'package:china_geography_atlas/main.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets(
    'One-hand zoom and map facts keep the current page and viewport',
    (t) async {
      t.view.devicePixelRatio = 1;
      t.view.physicalSize = const Size(1280, 800);
      addTearDown(t.view.reset);
      await t.pumpWidget(const ChinaGeographyAtlas());
      await t.pumpAndSettle();
      await t.tap(find.byTooltip('放大地图'));
      await t.pumpAndSettle();
      final controller = t
          .widget<InteractiveViewer>(find.byType(InteractiveViewer))
          .transformationController!;
      expect(controller.value.getMaxScaleOnAxis(), 1.5);
      await t.tap(find.text('长江 ⊕'));
      await t.pumpAndSettle();
      expect(find.text('继续看图'), findsOneWidget);
      await t.binding.handlePopRoute();
      await t.pumpAndSettle();
      expect(find.text('大河从哪里来？'), findsOneWidget);
      expect(controller.value.getMaxScaleOnAxis(), 1.5);
      await t.tap(find.text('看全图'));
      await t.pumpAndSettle();
      expect(controller.value.getMaxScaleOnAxis(), 1);
    },
  );
  testWidgets('All landmark entries, map labels, and directory return paths', (
    t,
  ) async {
    t.view.devicePixelRatio = 1;
    t.view.physicalSize = const Size(1280, 800);
    addTearDown(t.view.reset);
    await t.pumpWidget(const ChinaGeographyAtlas());
    Future<void> hit(Key key) async {
      final f = find.byKey(key);
      if (key.toString().contains('card-')) {
        await t.ensureVisible(f);
      }
      await t.tap(f);
      await t.pumpAndSettle();
    }

    for (final id in ['jiangsu', 'nanjing', 'oldtown']) {
      await hit(ValueKey('pin-$id'));
    }
    for (final id in ['lake', 'temple', 'gate']) {
      await hit(ValueKey('card-$id'));
      expect(find.text('回到老城地图'), findsOneWidget);
      await hit(const ValueKey('primary'));
    }
    await t.tap(find.text('目录'));
    await t.pumpAndSettle();
    await hit(const ValueKey('toc-gate'));
    for (final expected in ['老城里的三个地方', '湖边有什么？', '小船从哪里过？', '大河从哪里来？']) {
      await t.binding.handlePopRoute();
      await t.pumpAndSettle();
      expect(find.text(expected), findsOneWidget);
    }
    for (var i = 0; i < 3; i++) {
      await hit(const ValueKey('primary'));
    }
    await hit(const ValueKey('pin-lake'));
    expect(find.text('湖里怎么有小岛？'), findsOneWidget);
    expect(t.takeException(), isNull);
  });

  testWidgets(
    'Map view survives return and compact reading works at large type',
    (t) async {
      t.view.devicePixelRatio = 1;
      t.view.physicalSize = const Size(1280, 800);
      addTearDown(t.view.reset);
      await t.pumpWidget(const ChinaGeographyAtlas());
      final viewer = t.widget<InteractiveViewer>(
        find.byType(InteractiveViewer),
      );
      final ctrl = viewer.transformationController!;
      ctrl.value = Matrix4.diagonal3Values(1.7, 1.7, 1.0);
      await t.pump();
      expect(find.text('看全图'), findsOneWidget);
      await t.tap(find.byKey(const ValueKey('primary')));
      await t.pumpAndSettle();
      await t.binding.handlePopRoute();
      await t.pumpAndSettle();
      expect(ctrl.value.getMaxScaleOnAxis(), closeTo(1.7, .01));
      await t.tap(find.text('看全图'));
      await t.pumpAndSettle();
      expect(ctrl.value.getMaxScaleOnAxis(), 1);
      t.view.physicalSize = const Size(430, 740);
      t.platformDispatcher.textScaleFactorTestValue = 1.5;
      addTearDown(t.platformDispatcher.clearTextScaleFactorTestValue);
      await t.pumpAndSettle();
      await t.tap(find.text('目录'));
      await t.pumpAndSettle();
      await t.binding.handlePopRoute();
      await t.pumpAndSettle();
      expect(find.text('浏览目录'), findsNothing);
      for (var i = 0; i < 3; i++) {
        await t.tap(find.byKey(const ValueKey('primary')));
        await t.pumpAndSettle();
      }
      final gate = find.byKey(const ValueKey('card-gate'));
      await t.scrollUntilVisible(
        gate,
        120,
        scrollable: find.byType(Scrollable).last,
      );
      await t.tap(gate);
      await t.pumpAndSettle();
      expect(find.text('门里怎么还有门？'), findsOneWidget);
      expect(t.takeException(), isNull);
    },
  );
}
