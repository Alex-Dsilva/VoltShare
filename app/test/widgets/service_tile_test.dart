import 'package:amppark/api/models.dart';
import 'package:amppark/util/service_icons.dart';
import 'package:amppark/widgets/service_tile.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

Widget _wrap(Widget child, {double width = 360}) => MaterialApp(
      home: Scaffold(body: Center(child: SizedBox(width: width, child: child))),
    );

ServiceTile _tile({bool selected = false, VoidCallback? onTap, ServiceType service = ServiceType.charging}) =>
    ServiceTile(service: service, label: 'Charging only', selected: selected, onTap: onTap ?? () {});

/// The distinct tops of the tiles on screen: one per row, and every tile in a row is as tall as the others.
Set<double> _rows(WidgetTester tester) {
  final tiles = find.byType(ServiceTile);
  final heights = {for (var i = 0; i < tiles.evaluate().length; i++) tester.getSize(tiles.at(i)).height};
  expect(heights, hasLength(1), reason: 'tiles in a row line up');
  return {for (var i = 0; i < tiles.evaluate().length; i++) tester.getTopLeft(tiles.at(i)).dy};
}

void main() {
  testWidgets('shows the service icon over its label', (tester) async {
    await tester.pumpWidget(_wrap(_tile(service: ServiceType.parking)));
    expect(find.byIcon(serviceIcon(ServiceType.parking)), findsOneWidget);
    expect(find.text('Charging only'), findsOneWidget);
  });

  testWidgets('is at least 72 dp high', (tester) async {
    await tester.pumpWidget(_wrap(_tile()));
    expect(tester.getSize(find.byType(ServiceTile)).height, greaterThanOrEqualTo(72));
  });

  testWidgets('calls back once per tap', (tester) async {
    var taps = 0;
    await tester.pumpWidget(_wrap(_tile(onTap: () => taps++)));
    await tester.tap(find.byType(ServiceTile));
    expect(taps, 1);
  });

  testWidgets('selected shows a check, not just a colour, and says so to screen readers', (tester) async {
    await tester.pumpWidget(_wrap(_tile(selected: true)));
    expect(find.byIcon(Icons.check_circle), findsOneWidget);
    expect(tester.getSemantics(find.byType(ServiceTile)), isSemantics(label: 'Charging only', isButton: true, isSelected: true));
  });

  testWidgets('not selected has no check and says so', (tester) async {
    await tester.pumpWidget(_wrap(_tile()));
    expect(find.byIcon(Icons.check_circle), findsNothing);
    expect(tester.getSemantics(find.byType(ServiceTile)), isSemantics(label: 'Charging only', isButton: true, isSelected: false));
  });

  testWidgets('a long label wraps instead of overflowing a narrow tile', (tester) async {
    await tester.pumpWidget(_wrap(
      ServiceTile(service: ServiceType.both, label: 'Charging + parking', selected: true, onTap: () {}),
      width: 96,
    ));
    expect(tester.takeException(), isNull);
  });

  group('ServiceTiles', () {
    Widget tiles(List<ServiceType> options, ServiceType selected, ValueChanged<ServiceType> onSelected) => _wrap(
          ServiceTiles(options: [for (final s in options) (s, s.name)], selected: selected, onSelected: onSelected),
        );

    testWidgets('lays three choices out in one row, selecting by tap', (tester) async {
      ServiceType? picked;
      await tester.pumpWidget(tiles([ServiceType.both, ServiceType.charging, ServiceType.parking], ServiceType.both, (s) => picked = s));
      expect(_rows(tester), hasLength(1));
      await tester.tap(find.text('parking'));
      expect(picked, ServiceType.parking);
      expect(find.byIcon(Icons.check_circle), findsOneWidget);
    });

    testWidgets('lays four choices out two by two', (tester) async {
      await tester.pumpWidget(tiles(ServiceType.values, ServiceType.both, (_) {}));
      expect(_rows(tester), hasLength(2));
      expect(tester.takeException(), isNull);
    });
  });
}
