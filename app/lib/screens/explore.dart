import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';

import '../api/api_client.dart';
import '../api/models.dart';
import '../strings.dart';
import '../util/badge_style.dart';
import '../util/errors.dart';
import '../util/location.dart';
import '../util/service_icons.dart';
import '../widgets/listen_button.dart';
import '../widgets/map_bits.dart';
import 'station_card.dart';

const _defaultCenter = LatLng(12.9716, 77.5946); // Bengaluru, used when location is unavailable
const _radiusKm = 50.0;

class ExploreScreen extends StatefulWidget {
  const ExploreScreen({super.key, required this.api, required this.location, required this.onOpen});

  final ApiClient api;
  final LocationService location;
  final void Function(Listing) onOpen;

  @override
  State<ExploreScreen> createState() => _ExploreScreenState();
}

class _ExploreScreenState extends State<ExploreScreen> {
  ServiceType? _filter; // null means Both: no filter
  List<Listing> _listings = const [];
  String? _error;
  bool _loading = true;
  bool _located = false;
  LatLng? _position;
  bool _showMap = false; // list first: lighter on slow rural connections
  int _seq = 0;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load({bool askLocationAgain = false}) async {
    final seq = ++_seq;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      if (!_located || (askLocationAgain && _position == null)) {
        _position = await widget.location.current();
        _located = true;
      }
      final center = _position ?? _defaultCenter;
      final result = await widget.api.listings(lat: center.latitude, lng: center.longitude, radiusKm: _radiusKm, service: _filter);
      if (seq != _seq || !mounted) return; // a newer request replaced this one
      setState(() {
        _listings = result;
        _loading = false;
      });
    } on Object catch (e) {
      if (seq != _seq || !mounted) return;
      setState(() {
        _error = errorText(e);
        _loading = false;
      });
    }
  }

  void _setFilter(ServiceType? filter) {
    if (filter == _filter) return;
    setState(() => _filter = filter);
    _load();
  }

  void _showCard(Listing listing) {
    showModalBottomSheet<void>(
      context: context,
      builder: (sheetContext) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 8),
          child: StationCard(
            listing: listing,
            onTap: () {
              Navigator.pop(sheetContext);
              widget.onOpen(listing);
            },
          ),
        ),
      ),
    );
  }

  Widget _chip(String label, ServiceType? value) => Padding(
        padding: const EdgeInsets.only(right: 8),
        child: ChoiceChip(
          showCheckmark: false,
          avatar: Icon(serviceIcon(value ?? ServiceType.both), color: _filter == value ? Theme.of(context).colorScheme.onPrimary : null),
          label: Text(label),
          selected: _filter == value,
          onSelected: (_) => _setFilter(value),
        ),
      );

  /// What the Listen button says: how many places, and the first few with their rates.
  String get _spoken {
    if (_listings.isEmpty) return Strings.emptyStations;
    final first = _listings.take(3).map((l) => '${l.title}, ${ratesText(l)}').join('. ');
    return '${Strings.placesFound(_listings.length)} $first';
  }

  Widget _header() => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 12, 8, 4),
            child: Row(
              children: [
                Expanded(child: Text(Strings.exploreTitle, style: Theme.of(context).textTheme.headlineSmall)),
                ListenButton(text: _spoken),
                IconButton.filledTonal(
                  tooltip: _showMap ? Strings.showList : Strings.showMap,
                  icon: Icon(_showMap ? Icons.view_agenda_outlined : Icons.map_outlined),
                  onPressed: () => setState(() => _showMap = !_showMap),
                ),
              ],
            ),
          ),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.fromLTRB(16, 8, 8, 8),
            child: Row(children: [
              _chip(Strings.filterBoth, null),
              _chip(Strings.filterCharging, ServiceType.charging),
              _chip(Strings.filterParking, ServiceType.parking),
            ]),
          ),
          if (_located && _position == null)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
              child: Text(Strings.locationHint, style: Theme.of(context).textTheme.bodySmall),
            ),
        ],
      );

  @override
  Widget build(BuildContext context) {
    final mapReady = _showMap && _error == null && !(_loading && _listings.isEmpty);
    if (mapReady) {
      // Map-first, edge to edge, with the controls floating on a card above it.
      return Stack(children: [
        Positioned.fill(child: _body()),
        // Positioned, so the header doesn't decide the Stack's size and the map fills the screen.
        Positioned(
          top: 0,
          left: 0,
          right: 0,
          child: SafeArea(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
              child: Material(
                color: Theme.of(context).colorScheme.surface,
                elevation: 6,
                shadowColor: Colors.black38,
                borderRadius: BorderRadius.circular(20),
                child: _header(),
              ),
            ),
          ),
        ),
      ]);
    }
    return SafeArea(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [_header(), Expanded(child: _body())],
      ),
    );
  }

  Widget _body() {
    if (_loading && _listings.isEmpty) return const Center(child: CircularProgressIndicator());
    if (_error != null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(_error!, textAlign: TextAlign.center),
              const SizedBox(height: 12),
              FilledButton.tonal(onPressed: () => _load(askLocationAgain: true), child: const Text(Strings.retry)),
            ],
          ),
        ),
      );
    }
    if (_showMap) return _StationMap(center: _position ?? _defaultCenter, listings: _listings, onTap: _showCard);
    return RefreshIndicator(
      onRefresh: () => _load(askLocationAgain: true),
      child: _listings.isEmpty
          ? ListView(children: [
              const SizedBox(height: 64),
              Icon(Icons.ev_station_outlined, size: 64, color: Theme.of(context).colorScheme.outline),
              Padding(
                padding: const EdgeInsets.all(24),
                child: Text(Strings.emptyStations, textAlign: TextAlign.center, style: Theme.of(context).textTheme.titleMedium),
              ),
            ])
          : ListView.builder(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.only(bottom: 16),
              itemCount: _listings.length,
              itemBuilder: (context, i) => StationCard(listing: _listings[i], onTap: () => widget.onOpen(_listings[i])),
            ),
    );
  }
}

class _StationMap extends StatelessWidget {
  const _StationMap({required this.center, required this.listings, required this.onTap});

  final LatLng center;
  final List<Listing> listings;
  final void Function(Listing) onTap;

  @override
  Widget build(BuildContext context) {
    return FlutterMap(
      options: MapOptions(
        initialCenter: center,
        initialZoom: 10,
        // Open framed on the results, clear of the floating header at the top.
        initialCameraFit: listings.isEmpty
            ? null
            : CameraFit.coordinates(
                coordinates: [for (final l in listings) LatLng(l.latitude, l.longitude)],
                padding: const EdgeInsets.fromLTRB(48, 280, 48, 64),
                maxZoom: 15,
              ),
      ),
      children: [
        stationTiles(context),
        MarkerLayer(markers: [
          for (final l in listings)
            Marker(
              point: LatLng(l.latitude, l.longitude),
              width: StationPin.width,
              height: StationPin.height,
              alignment: Alignment.topCenter,
              child: Semantics(
                button: true,
                label: l.title,
                child: GestureDetector(
                  onTap: () => onTap(l),
                  // Earned trust shows in brand green; unverified places stay grey.
                  child: StationPin(
                    color: badgeStyle(l.verificationBadge).strong ? Theme.of(context).colorScheme.primary : const Color(0xFF6B7280),
                    icon: serviceIcon(l.services),
                  ),
                ),
              ),
            ),
        ]),
        const RichAttributionWidget(attributions: [TextSourceAttribution(mapCredit)]),
      ],
    );
  }
}
