import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:http/http.dart' as http;
import 'package:intl/intl.dart';
import 'package:latlong2/latlong.dart';

import '../api/api_client.dart';
import '../audio/speaker.dart';
import '../auth/session.dart';
import '../nav/route.dart';
import '../range/range_model.dart';
import '../range/range_store.dart';
import '../strings.dart';
import '../util/location.dart';
import '../util/platform_actions.dart';
import '../widgets/map_bits.dart';

/// In-app turn-by-turn to a station: live position, route line, the next turn spoken aloud, rerouting when the driver
/// leaves the route, and the battery they should arrive with (from the range learner).
class NavigationScreen extends StatefulWidget {
  const NavigationScreen({
    super.key,
    required this.destination,
    required this.title,
    required this.location,
    required this.api,
    required this.session,
    this.client,
    this.routeBase = osrmBase,
  });

  final LatLng destination;
  final String title;
  final LocationService location;
  final ApiClient api;
  final Session session;

  /// For tests; a fresh client otherwise.
  final http.Client? client;
  final String routeBase;

  @override
  State<NavigationScreen> createState() => _NavigationScreenState();
}

class _NavigationScreenState extends State<NavigationScreen> {
  late final http.Client _http = widget.client ?? http.Client();
  final _map = MapController();
  StreamSubscription<GpsFix>? _sub;

  NavRoute? _route;
  NavProgress? _progress;
  GpsFix? _fix;
  String? _error;
  bool _fetching = false;
  bool _follow = true;
  bool _muted = false;
  bool _arrived = false;
  int _offCount = 0;
  DateTime _lastReroute = DateTime(0);
  final _spoken = <String>{};

  // Range: what the driver should arrive with.
  RangeEstimate? _range;
  double? _soc;

  @override
  void initState() {
    super.initState();
    keepScreenOn(true);
    _sub = widget.location.track(purpose: Strings.navigatingTo(widget.title)).listen(
          _onFix,
          onError: (_) => setState(() => _error = Strings.navNoLocation),
        );
    _loadRange();
  }

  @override
  void dispose() {
    keepScreenOn(false);
    _sub?.cancel();
    if (widget.client == null) _http.close();
    super.dispose();
  }

  Future<void> _loadRange() async {
    try {
      final store = await RangeStore.open();
      final last = store.lastSoc;
      final model = widget.session.profile?.evModel;
      if (last == null || model == null || DateTime.now().difference(last.at) > const Duration(hours: 12)) return;
      final v = (await widget.api.vehicles()).where((v) => v.modelName == model).firstOrNull;
      if (v == null || !mounted) return;
      setState(() {
        _soc = last.soc;
        _range = estimateRange(ratedRangeKm: v.realWorldRangeKm, mode: store.mode, history: store.trips(model));
      });
    } on Object {
      // Navigation works without the battery line.
    }
  }

  Future<void> _fetchRoute(LatLng from) async {
    if (_fetching) return;
    _fetching = true;
    try {
      final r = await fetchRoute(_http, from, widget.destination, base: widget.routeBase);
      if (!mounted) return;
      setState(() {
        _route = r;
        _progress = progressOn(r, from);
        _error = null;
        _spoken.clear();
      });
    } on Object {
      if (mounted) setState(() => _error = Strings.navNoRoute);
    } finally {
      _fetching = false;
    }
  }

  void _say(String key, String text) {
    if (_muted || !_spoken.add(key)) return;
    SpeakerScope.maybeOf(context)?.speak(text);
  }

  void _onFix(GpsFix fix) {
    setState(() => _fix = fix);
    if (_follow) {
      final moving = fix.speedMps > 2 && fix.headingDeg >= 0;
      try {
        _map.moveAndRotate(fix.at, 17, moving ? -fix.headingDeg : _map.camera.rotation);
      } on Object {
        // The map is not laid out yet; the next fix moves it.
      }
    }
    final route = _route;
    if (route == null) {
      _fetchRoute(fix.at);
      return;
    }
    final p = progressOn(route, fix.at, fromIndex: _progress?.index ?? 0);
    setState(() => _progress = p);

    // Off the route for three decent fixes in a row: ask for a new one (at most every 10 s).
    if (p.offRouteM > 50 && fix.accuracyM < 30) {
      _offCount++;
      if (_offCount >= 3 && DateTime.now().difference(_lastReroute) > const Duration(seconds: 10)) {
        _lastReroute = DateTime.now();
        _offCount = 0;
        _say('reroute-${_lastReroute.millisecondsSinceEpoch}', Strings.rerouting);
        _route = null;
        _fetchRoute(fix.at);
      }
      return;
    }
    _offCount = 0;

    final next = p.nextStep;
    if (next == null) return;
    final step = route.steps[next];
    final d = metresToStep(route, p, next);
    if (step.type == 'arrive' && d < 30) {
      if (!_arrived) setState(() => _arrived = true);
      _say('arrived', Strings.arrived);
      return;
    }
    // A heads-up early, then the instruction itself at the turn; more warning at speed.
    final early = fix.speedMps > 15 ? 800.0 : 300.0;
    if (d <= early && d > 80) _say('$next-early', '${Strings.inDistance(distanceText(d))}, ${instruction(step)}');
    if (d <= 50) _say('$next-now', instruction(step));
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final route = _route, p = _progress, fix = _fix;
    final next = (route != null && p != null && p.nextStep != null) ? route.steps[p.nextStep!] : null;
    final toNext = next == null ? null : metresToStep(route!, p!, p.nextStep!);
    final leftM = route == null || p == null ? null : (route.distanceM - p.travelledM).clamp(0, double.infinity).toDouble();
    final eta = route == null || leftM == null
        ? null
        : DateTime.now().add(Duration(seconds: (route.durationS * leftM / (route.distanceM == 0 ? 1 : route.distanceM)).round()));
    final arriveSoc = (_range != null && _soc != null && leftM != null) ? _range!.socAfter(_soc!, leftM / 1000) : null;

    return Scaffold(
      body: Stack(children: [
        FlutterMap(
          mapController: _map,
          options: MapOptions(
            initialCenter: widget.destination,
            initialZoom: 14,
            onPositionChanged: (_, hasGesture) {
              if (hasGesture && _follow) setState(() => _follow = false);
            },
          ),
          children: [
            stationTiles(context),
            if (route != null)
              PolylineLayer(polylines: [
                Polyline(points: route.line, strokeWidth: 9, color: scheme.secondary, borderStrokeWidth: 3, borderColor: scheme.onPrimary),
              ]),
            MarkerLayer(markers: [
              Marker(
                point: widget.destination,
                width: StationPin.width,
                height: StationPin.height,
                alignment: Alignment.topCenter,
                child: StationPin(color: scheme.primary),
              ),
              if (fix != null)
                Marker(
                  point: fix.at,
                  width: 52,
                  height: 52,
                  child: Container(
                    decoration: BoxDecoration(
                      color: scheme.surface,
                      shape: BoxShape.circle,
                      boxShadow: const [BoxShadow(color: Colors.black38, blurRadius: 10)],
                    ),
                    child: Transform.rotate(
                      // The map already turns with the heading while following, so the arrow points up.
                      angle: _follow ? 0 : fix.headingDeg * 3.14159 / 180,
                      child: Icon(Icons.navigation, color: scheme.onSurface, size: 32),
                    ),
                  ),
                ),
            ]),
            const RichAttributionWidget(attributions: [TextSourceAttribution('$mapCredit · OSRM')]),
          ],
        ),
        // The next turn.
        SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Material(
              color: scheme.primary,
              borderRadius: BorderRadius.circular(24),
              elevation: 6,
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Row(children: [
                  Icon(next == null ? Icons.navigation : (_arrived ? Icons.flag : maneuverIcon(next)), size: 48, color: scheme.onPrimary),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
                      Text(
                        _error ?? (_arrived ? Strings.arrived : (toNext == null ? Strings.findingRoute : distanceText(toNext))),
                        key: const Key('nav-distance'),
                        style: theme.textTheme.headlineMedium?.copyWith(color: scheme.onPrimary),
                      ),
                      if (next != null && !_arrived && _error == null)
                        Text(instruction(next), style: theme.textTheme.titleMedium?.copyWith(color: scheme.onPrimary), maxLines: 2),
                    ]),
                  ),
                ]),
              ),
            ),
          ),
        ),
      ]),
      floatingActionButton: _follow
          ? null
          : FloatingActionButton.extended(
              onPressed: () => setState(() => _follow = true),
              icon: const Icon(Icons.my_location),
              label: const Text(Strings.recenter),
            ),
      bottomNavigationBar: SafeArea(
        child: Container(
          padding: const EdgeInsets.fromLTRB(20, 14, 12, 14),
          decoration: BoxDecoration(
            color: scheme.surfaceContainerLow,
            borderRadius: const BorderRadius.vertical(top: Radius.circular(28)),
          ),
          child: Row(children: [
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
                Text(
                  eta == null ? widget.title : '${DateFormat('h:mm a').format(eta)} · ${distanceText(leftM!)}',
                  style: theme.textTheme.titleLarge,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
                if (_range != null && _soc != null && leftM != null)
                  Text(
                    arriveSoc == null ? Strings.notEnoughCharge : Strings.arriveWith(arriveSoc.round()),
                    key: const Key('arrive-soc'),
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: arriveSoc == null || arriveSoc < 10 ? scheme.error : scheme.onSurfaceVariant,
                      fontWeight: FontWeight.w600,
                    ),
                  )
                else
                  Text(widget.title, style: theme.textTheme.bodyMedium?.copyWith(color: scheme.onSurfaceVariant), maxLines: 1),
              ]),
            ),
            IconButton(
              tooltip: _muted ? Strings.unmute : Strings.mute,
              onPressed: () => setState(() => _muted = !_muted),
              icon: Icon(_muted ? Icons.volume_off : Icons.volume_up),
            ),
            if (_error == Strings.navNoRoute && fix != null)
              IconButton(tooltip: Strings.retry, onPressed: () => _fetchRoute(fix.at), icon: const Icon(Icons.refresh)),
            FilledButton(
              key: const Key('end-nav'),
              style: FilledButton.styleFrom(backgroundColor: scheme.error, foregroundColor: scheme.onError, minimumSize: const Size(80, 48)),
              onPressed: () => Navigator.pop(context),
              child: const Text(Strings.endNav),
            ),
          ]),
        ),
      ),
    );
  }
}
