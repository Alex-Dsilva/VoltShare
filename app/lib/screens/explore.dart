import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';

import '../api/api_client.dart';
import '../api/models.dart';
import '../config.dart';
import '../strings.dart';
import '../util/badge_style.dart';
import '../util/errors.dart';
import '../util/location.dart';
import '../util/service_icons.dart';
import '../widgets/listen_button.dart';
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
          avatar: Icon(serviceIcon(value ?? ServiceType.both)),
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

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 8, 4, 0),
            child: Row(
              children: [
                Expanded(
                  child: SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(children: [
                      _chip(Strings.filterBoth, null),
                      _chip(Strings.filterCharging, ServiceType.charging),
                      _chip(Strings.filterParking, ServiceType.parking),
                    ]),
                  ),
                ),
                ListenButton(text: _spoken),
                IconButton(
                  tooltip: _showMap ? Strings.showList : Strings.showMap,
                  icon: Icon(_showMap ? Icons.list : Icons.map_outlined),
                  onPressed: () => setState(() => _showMap = !_showMap),
                ),
              ],
            ),
          ),
          if (_located && _position == null)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 4),
              child: Text(Strings.locationHint, style: Theme.of(context).textTheme.bodySmall),
            ),
          Expanded(child: _body()),
        ],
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
              Padding(
                padding: const EdgeInsets.all(32),
                child: Text(Strings.emptyStations, textAlign: TextAlign.center),
              ),
            ])
          : ListView.builder(
              physics: const AlwaysScrollableScrollPhysics(),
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
      options: MapOptions(initialCenter: center, initialZoom: 10),
      children: [
        // shortcut: OpenStreetMap's public tile server is for light use; switch to a free-tier tile provider (MapTiler, Stadia) before real traffic.
        TileLayer(urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', userAgentPackageName: appPackageName),
        MarkerLayer(markers: [
          for (final l in listings)
            Marker(
              point: LatLng(l.latitude, l.longitude),
              width: 48,
              height: 48,
              child: Semantics(
                button: true,
                label: l.title,
                child: GestureDetector(
                  onTap: () => onTap(l),
                  child: Icon(Icons.ev_station, size: 40, color: badgeStyle(l.verificationBadge).color),
                ),
              ),
            ),
        ]),
        const RichAttributionWidget(attributions: [TextSourceAttribution('© OpenStreetMap contributors')]),
      ],
    );
  }
}
