import 'package:amppark/api/api_client.dart';
import 'package:amppark/api/models.dart';
import 'package:amppark/screens/explore.dart';
import 'package:amppark/screens/station_card.dart';
import 'package:amppark/strings.dart';
import 'package:flutter/material.dart';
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

Future<void> _pump(WidgetTester tester, _Server server, FakeLocation location, {void Function(Listing)? onOpen}) async {
  await tester.pumpWidget(MaterialApp(
    home: Scaffold(body: ExploreScreen(api: server.api, location: location, onOpen: onOpen ?? (_) {})),
  ));
  await tester.pumpAndSettle();
}

void main() {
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
}
