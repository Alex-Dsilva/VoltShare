import 'package:amppark/api/api_client.dart';
import 'package:amppark/api/models.dart';
import 'package:amppark/screens/explore.dart';
import 'package:amppark/screens/station_card.dart';
import 'package:amppark/strings.dart';
import 'package:amppark/util/service_icons.dart';
import 'package:amppark/widgets/listen_button.dart';
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:latlong2/latlong.dart';

import '../support/fakes.dart';

class _Server {
  _Server(this.respond);

  final http.Response Function(http.Request) respond;
  final requests = <Uri>[];

  ApiClient get api => apiWith((r) async {
        requests.add(r.url);
        return respond(r);
      }, FakeAuthService());
}

http.Response _ok(List<Map<String, dynamic>> listings) => jsonResponse({'count': listings.length, 'listings': listings});

Future<void> _pump(
  WidgetTester tester,
  _Server server,
  FakeLocation location, {
  void Function(Listing)? onOpen,
  FakeSpeaker? speaker,
}) async {
  await tester.pumpWidget(MaterialApp(
    home: withSpeaker(speaker ?? FakeSpeaker(), Scaffold(body: ExploreScreen(api: server.api, location: location, onOpen: onOpen ?? (_) {}))),
  ));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('the filter chips carry icons', (tester) async {
    final server = _Server((r) => _ok([listingJson('a', 'A')]));
    await _pump(tester, server, FakeLocation(const LatLng(12.97, 77.59)));
    for (final (label, icon) in [
      (Strings.filterBoth, serviceIcon(ServiceType.both)),
      (Strings.filterCharging, serviceIcon(ServiceType.charging)),
      (Strings.filterParking, serviceIcon(ServiceType.parking)),
    ]) {
      expect(find.descendant(of: find.widgetWithText(ChoiceChip, label), matching: find.byIcon(icon)), findsOneWidget, reason: label);
    }
  });

  testWidgets('each card leads with the icon of what the place offers', (tester) async {
    final server = _Server((r) => _ok([
          listingJson('a', 'Both place'),
          listingJson('b', 'Parking place', services: 'PARKING_ONLY', charging: 0, parking: 2000),
        ]));
    await _pump(tester, server, FakeLocation(const LatLng(12.97, 77.59)));
    Finder inCard(String title, IconData icon) =>
        find.descendant(of: find.widgetWithText(StationCard, title), matching: find.byIcon(icon));
    expect(inCard('Both place', serviceIcon(ServiceType.both)), findsOneWidget);
    expect(inCard('Parking place', serviceIcon(ServiceType.parking)), findsOneWidget);
  });

  testWidgets('the Listen button reads the nearest places with their rates', (tester) async {
    final speaker = FakeSpeaker();
    final server = _Server((r) => _ok([listingJson('a', 'Both place'), listingJson('b', 'Second place')]));
    await _pump(tester, server, FakeLocation(const LatLng(12.97, 77.59)), speaker: speaker);
    await tester.tap(find.byType(ListenButton));
    await tester.pump();
    expect(speaker.spokenTexts.single, contains('2 places'));
    expect(speaker.spokenTexts.single, contains('Both place'));
    expect(speaker.spokenTexts.single, contains('35 rupees per hour charging'));
  });

  testWidgets('the Listen button says so when there are no places', (tester) async {
    final speaker = FakeSpeaker();
    await _pump(tester, _Server((r) => _ok([])), FakeLocation(const LatLng(12.97, 77.59)), speaker: speaker);
    await tester.tap(find.byType(ListenButton));
    await tester.pump();
    expect(speaker.spokenTexts.single, Strings.emptyStations);
  });

  testWidgets('cards show the rates from paise and omit a service with no price', (tester) async {
    final server = _Server((r) => _ok([
          listingJson('a', 'Both place', distanceKm: 4.2),
          listingJson('b', 'Parking place', services: 'PARKING_ONLY', charging: 0, parking: 2000),
        ]));
    await _pump(tester, server, FakeLocation(const LatLng(12.97, 77.59)));
    expect(find.text('₹35.00/hr charging + ₹25.00/hr parking'), findsOneWidget);
    expect(find.text('₹20.00/hr parking'), findsOneWidget);
    expect(find.text('4.2 km away'), findsOneWidget);
    expect(find.textContaining('km away'), findsOneWidget, reason: 'no distance shown when the API gave none');
    expect(find.text('98% reliable'), findsNWidgets(2));
  });

  testWidgets('the list keeps the order the server returned', (tester) async {
    final server = _Server((r) => _ok([listingJson('z', 'Zed place'), listingJson('a', 'Alpha place')]));
    await _pump(tester, server, FakeLocation(const LatLng(12.97, 77.59)));
    final titles = tester.widgetList<StationCard>(find.byType(StationCard)).map((c) => c.listing.title).toList();
    expect(titles, ['Zed place', 'Alpha place']);
  });

  testWidgets('choosing the Charging chip refetches for charging', (tester) async {
    final server = _Server((r) => _ok([listingJson('a', 'A')]));
    await _pump(tester, server, FakeLocation(const LatLng(12.97, 77.59)));
    expect(server.requests.last.queryParameters.containsKey('serviceType'), isFalse, reason: 'Both means no filter');
    await tester.tap(find.text(Strings.filterCharging));
    await tester.pumpAndSettle();
    expect(server.requests.last.queryParameters['serviceType'], 'CHARGING_ONLY');
    await tester.tap(find.text(Strings.filterParking));
    await tester.pumpAndSettle();
    expect(server.requests.last.queryParameters['serviceType'], 'PARKING_ONLY');
    await tester.tap(find.text(Strings.filterBoth));
    await tester.pumpAndSettle();
    expect(server.requests.last.queryParameters.containsKey('serviceType'), isFalse);
  });

  testWidgets('the request is centred on the user when location is available', (tester) async {
    final server = _Server((r) => _ok([]));
    await _pump(tester, server, FakeLocation(const LatLng(11.41, 76.69)));
    expect(server.requests.single.queryParameters['lat'], '11.41');
    expect(server.requests.single.queryParameters['lng'], '76.69');
    expect(find.text(Strings.locationHint), findsNothing);
  });

  testWidgets('with location denied it still loads around the default centre and says why', (tester) async {
    final server = _Server((r) => _ok([listingJson('a', 'A')]));
    await _pump(tester, server, FakeLocation(null));
    expect(server.requests.single.queryParameters['lat'], '12.9716');
    expect(server.requests.single.queryParameters['lng'], '77.5946');
    expect(find.text(Strings.locationHint), findsOneWidget);
    expect(find.byType(StationCard), findsOneWidget);
  });

  testWidgets('a failed load shows a retry button that fetches again', (tester) async {
    var fail = true;
    final server = _Server((r) => fail ? http.Response('bad gateway', 502) : _ok([listingJson('a', 'A')]));
    await _pump(tester, server, FakeLocation(const LatLng(12.97, 77.59)));
    expect(find.text(Strings.errGeneric), findsOneWidget);
    expect(find.byType(StationCard), findsNothing);

    fail = false;
    await tester.tap(find.text(Strings.retry));
    await tester.pumpAndSettle();
    expect(find.byType(StationCard), findsOneWidget);
    expect(find.text(Strings.errGeneric), findsNothing);
  });

  testWidgets('a 429 shows the rate-limit text', (tester) async {
    final server = _Server((r) => jsonResponse({'error': 'rate_limited'}, 429));
    await _pump(tester, server, FakeLocation(const LatLng(12.97, 77.59)));
    expect(find.text(Strings.errRateLimited), findsOneWidget);
  });

  testWidgets('an empty result shows the empty state', (tester) async {
    final server = _Server((r) => _ok([]));
    await _pump(tester, server, FakeLocation(const LatLng(12.97, 77.59)));
    expect(find.text(Strings.emptyStations), findsOneWidget);
  });

  testWidgets('tapping a card opens that station', (tester) async {
    Listing? opened;
    final server = _Server((r) => _ok([listingJson('a', 'Alpha place')]));
    await _pump(tester, server, FakeLocation(const LatLng(12.97, 77.59)), onOpen: (l) => opened = l);
    await tester.tap(find.text('Alpha place'));
    expect(opened?.id, 'a');
  });

  testWidgets('a place with an overnight pass shows its night price', (tester) async {
    final server = _Server((r) => _ok([listingJson('a', 'Night place', overnight: 25000)]));
    await _pump(tester, server, FakeLocation(const LatLng(12.97, 77.59)));
    expect(find.text('₹35.00/hr charging + ₹25.00/hr parking · ₹250.00 overnight pass'), findsOneWidget);
  });

  testWidgets('the map view fills the screen under the floating header, with a pin per place', (tester) async {
    final server = _Server((r) => _ok([listingJson('a', 'Alpha place'), listingJson('b', 'Beta place')]));
    await _pump(tester, server, FakeLocation(const LatLng(12.97, 77.59)));
    await tester.tap(find.byTooltip(Strings.showMap));
    await tester.pump();
    final screen = tester.getSize(find.byType(Scaffold));
    expect(tester.getSize(find.byType(FlutterMap)), screen, reason: 'the header must not shrink the map');
    expect(find.bySemanticsLabel('Alpha place'), findsOneWidget);
    expect(find.bySemanticsLabel('Beta place'), findsOneWidget);
  });
}
