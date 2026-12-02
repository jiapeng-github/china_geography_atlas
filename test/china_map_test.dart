import 'package:china_geography_atlas/china_map.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('District links, parent navigation and the home shortcut', (
    tester,
  ) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(1100, 710);
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) {
            return Scaffold(
              body: TextButton(
                onPressed: () {
                  Navigator.push(
                    context,
                    MaterialPageRoute<void>(
                      builder: (_) => const ChinaMapPage(initialPlace: '南京'),
                    ),
                  );
                },
                child: const Text('打开南京'),
              ),
            );
          },
        ),
      ),
    );
    await tester.tap(find.text('打开南京'));
    await tester.pumpAndSettle();
    expect(find.text('南京有哪些区？'), findsOneWidget);
    await tester.enterText(find.byType(TextField), '栖霞');
    await tester.tap(find.byKey(const ValueKey('栖霞区')));
    await tester.pumpAndSettle();
    expect(find.textContaining('栖霞区属于江苏省南京市'), findsOneWidget);
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(find.text('江苏省 · 13 个设区市'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('南京市')));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('返回探索首页'));
    await tester.pumpAndSettle();
    expect(find.text('打开南京'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('The administrative preview opens the region under the tap', (
    tester,
  ) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(750, 500);
    addTearDown(tester.view.reset);
    String? picked;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: ChinaMapPreview(onSelect: (name) => picked = name),
        ),
      ),
    );
    await tester.pumpAndSettle();
    // Well inside Xinjiang in the national projection.
    await tester.tapAt(const Offset(160, 163));
    expect(picked, '新疆维吾尔自治区');
    expect(provinceNames, hasLength(34));
    expect(jiangsuCityNames, hasLength(13));
  });
}
