import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';

import '../api/api_client.dart';
import '../api/models.dart';
import '../config.dart';
import '../strings.dart';
import '../util/errors.dart';
import '../util/location.dart';
import '../util/money.dart';
import '../util/photo_upload.dart';
import '../util/validators.dart';
import '../widgets/listen_button.dart';
import '../widgets/service_tile.dart';

const _defaultCenter = LatLng(12.9716, 77.5946); // Bengaluru, used when there is no GPS fix
const _maxPhotoBytes = 5000000; // the server's limit

/// The map the host taps to drop the pin. Swappable so tests need no map tiles.
typedef PinPicker = Widget Function(BuildContext context, LatLng center, LatLng? pin, ValueChanged<LatLng> onChanged);

Widget mapPinPicker(BuildContext context, LatLng center, LatLng? pin, ValueChanged<LatLng> onChanged) {
  return SizedBox(
    height: 260,
    child: ClipRRect(
      borderRadius: BorderRadius.circular(12),
      child: FlutterMap(
        options: MapOptions(initialCenter: pin ?? center, initialZoom: 14, onTap: (_, point) => onChanged(point)),
        children: [
          TileLayer(urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', userAgentPackageName: appPackageName),
          MarkerLayer(markers: [
            if (pin != null)
              Marker(
                point: pin,
                width: 48,
                height: 48,
                alignment: Alignment.topCenter,
                child: const Icon(Icons.location_pin, size: 44, color: Colors.red),
              ),
          ]),
          const RichAttributionWidget(attributions: [TextSourceAttribution('© OpenStreetMap contributors')]),
        ],
      ),
    ),
  );
}

/// One scrolling page to list a place: where, what, photo, how to get paid, safety.
class HostOnboardingScreen extends StatefulWidget {
  const HostOnboardingScreen({
    super.key,
    required this.api,
    required this.location,
    required this.pickPhoto,
    required this.onDone,
    this.pinPicker = mapPinPicker,
  });

  final ApiClient api;
  final LocationService location;
  final Future<PickedPhoto?> Function() pickPhoto;
  final void Function(Listing) onDone;
  final PinPicker pinPicker;

  @override
  State<HostOnboardingScreen> createState() => _HostOnboardingScreenState();
}

class _HostOnboardingScreenState extends State<HostOnboardingScreen> {
  final _title = TextEditingController();
  final _landmark = TextEditingController();
  final _address = TextEditingController();
  final _charging = TextEditingController(text: '40');
  final _parking = TextEditingController(text: '20');
  final _overnight = TextEditingController();
  final _upi = TextEditingController();
  final _phone = TextEditingController();

  LatLng _center = _defaultCenter;
  LatLng? _pin;
  bool _noFix = false;

  ServiceType _service = ServiceType.both;
  String _socket = '16A Heavy Duty';

  PickedPhoto? _photo;
  String? _photoUrl;
  String? _photoError;
  bool _uploading = false;

  bool _suggesting = false;
  bool _okSocket = false;
  bool _okMcb = false;
  bool _okParking = false;
  bool _okConnection = false;
  bool _submitting = false;
  String? _submitError;

  @override
  void initState() {
    super.initState();
    _locate();
  }

  @override
  void dispose() {
    for (final c in [_title, _landmark, _address, _charging, _parking, _overnight, _upi, _phone]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _locate() async {
    final fix = await widget.location.current();
    if (!mounted) return;
    setState(() {
      if (fix == null) {
        _noFix = true;
      } else {
        _center = fix;
        _pin = fix;
      }
    });
  }

  // ---- values ----

  /// "33.33" -> 3333 paise, exactly; null when it is not a number.
  int? _paise(String text) {
    final rupees = double.tryParse(text.trim());
    return rupees == null ? null : (rupees * 100).round();
  }

  String? get _chargingError {
    if (!_service.offersCharging) return null;
    final p = _paise(_charging.text);
    return p == null ? Strings.chargingLimit : chargingPriceError(p);
  }

  String? get _parkingError {
    if (!_service.offersParking) return null;
    final p = _paise(_parking.text);
    return p == null ? Strings.parkingLimit : parkingPriceError(p);
  }

  /// The pass is optional, so an empty field is fine; only a price outside ₹150-₹300 is an error.
  String? get _overnightError {
    if (_service != ServiceType.both || _overnight.text.trim().isEmpty) return null;
    final p = _paise(_overnight.text);
    return p == null ? Strings.overnightLimit : overnightPriceError(p);
  }

  bool get _upiOk => isUpiId(_upi.text.trim());
  bool get _phoneOk => _phone.text.trim().isEmpty || isPhone(_phone.text.trim());

  /// Only the boxes for what the place offers are asked, and every one of them is required.
  bool get _chargingSafe => !_service.offersCharging || (_okSocket && _okMcb && _okConnection);
  bool get _parkingSafe => !_service.offersParking || _okParking;

  /// What the host still has to do, in words; price and phone mistakes show under their own fields instead.
  List<String> get _missing => [
        if (_title.text.trim().isEmpty) Strings.missingName,
        if (_pin == null) Strings.missingPin,
        if (_photoUrl == null || _uploading) Strings.missingPhoto,
        if (!_upiOk) Strings.missingUpi,
        if (!_chargingSafe || !_parkingSafe) Strings.missingSafety,
      ];

  bool get _canSubmit =>
      _missing.isEmpty &&
      _chargingError == null &&
      _parkingError == null &&
      _overnightError == null &&
      _phoneOk &&
      !_submitting;

  // ---- actions ----

  Future<void> _takePhoto() async {
    if (_uploading) return;
    setState(() => _photoError = null);
    PickedPhoto? picked;
    try {
      picked = await widget.pickPhoto();
    } on Object {
      picked = null; // camera permission denied or no camera
    }
    if (!mounted) return;
    if (picked == null) {
      setState(() => _photoError = Strings.photoNeeded);
      return;
    }
    if (picked.bytes.length > _maxPhotoBytes) {
      setState(() => _photoError = Strings.photoTooBig);
      return;
    }
    setState(() {
      _photo = picked;
      _photoUrl = null;
      _uploading = true;
    });
    try {
      final url = await uploadPhoto(widget.api, picked.bytes, picked.contentType);
      if (mounted) setState(() => _photoUrl = url);
    } on Object catch (e) {
      if (mounted) setState(() => _photoError = errorText(e));
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  Future<void> _suggest() async {
    if (_suggesting) return;
    setState(() => _suggesting = true);
    try {
      final base = (_paise(_charging.text) ?? 4000).clamp(2000, 12000).toInt();
      final quote = await widget.api.priceQuote(baseRatePaise: base, when: DateTime.now());
      if (mounted) setState(() => _charging.text = rupeesInput(quote.paise.clamp(2000, 12000).toInt()));
    } on Object catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(e))));
    } finally {
      if (mounted) setState(() => _suggesting = false);
    }
  }

  Future<void> _submit() async {
    if (_submitting) return;
    setState(() {
      _submitting = true;
      _submitError = null;
    });
    try {
      final listing = await widget.api.onboard(ListingDraft(
        title: _title.text.trim(),
        address: _address.text.trim(),
        landmark: _landmark.text.trim(),
        latitude: _pin!.latitude,
        longitude: _pin!.longitude,
        services: _service,
        chargingPaise: _paise(_charging.text) ?? 0,
        parkingPaise: _paise(_parking.text) ?? 0,
        overnightPaise: _overnight.text.trim().isEmpty ? 0 : _paise(_overnight.text) ?? 0,
        socketType: _socket,
        photoUrl: _photoUrl!,
        upiId: _upi.text.trim(),
        phone: _phone.text.trim().isEmpty ? null : _phone.text.trim(),
        attestConnection: _service.offersCharging && _okConnection,
        attestSafety: _chargingSafe && _parkingSafe,
      ));
      if (mounted) widget.onDone(listing);
    } on Object catch (e) {
      if (mounted) setState(() => _submitError = errorText(e));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  // ---- build ----

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text(Strings.onboardTitle), actions: const [ListenButton(text: Strings.onboardSpoken)]),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _section(theme, Strings.stepWhere, _where(theme)),
              _section(theme, Strings.stepWhat, _what(theme)),
              _section(theme, Strings.stepPhoto, _photoStep(theme)),
              _section(theme, Strings.stepPaid, _paid(theme)),
              _section(theme, Strings.stepSafety, _safety(theme)),
              if (_missing.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: Text('${Strings.stillNeeded}: ${_missing.join(', ')}', style: theme.textTheme.bodyMedium),
                ),
              if (_submitError != null)
                Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: Text(_submitError!, style: TextStyle(color: theme.colorScheme.error)),
                ),
              FilledButton(
                key: const Key('submit'),
                style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
                onPressed: _canSubmit ? _submit : null,
                child: _submitting
                    ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                    : const Text(Strings.listMyPlace),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _section(ThemeData theme, String title, Widget body) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Semantics(header: true, child: Text(title, style: theme.textTheme.titleLarge)),
          const SizedBox(height: 12),
          body,
        ],
      ),
    );
  }

  Widget _where(ThemeData theme) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        TextField(
          key: const Key('title-field'),
          controller: _title,
          textCapitalization: TextCapitalization.words,
          maxLength: 80,
          decoration: const InputDecoration(labelText: Strings.placeNameLabel),
          onChanged: (_) => setState(() {}),
        ),
        TextField(
          key: const Key('landmark-field'),
          controller: _landmark,
          maxLength: 120,
          decoration: const InputDecoration(labelText: Strings.landmarkLabel),
        ),
        TextField(
          key: const Key('address-field'),
          controller: _address,
          maxLength: 200,
          decoration: const InputDecoration(labelText: Strings.addressLabel),
        ),
        const SizedBox(height: 8),
        Text(_noFix ? Strings.pinHintNoLocation : Strings.pinHint, style: theme.textTheme.bodyMedium),
        const SizedBox(height: 8),
        widget.pinPicker(context, _center, _pin, (point) => setState(() => _pin = point)),
      ],
    );
  }

  Widget _what(ThemeData theme) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ServiceTiles(
          options: const [
            (ServiceType.both, Strings.serviceBoth),
            (ServiceType.charging, Strings.serviceCharging),
            (ServiceType.parking, Strings.serviceParking),
          ],
          selected: _service,
          onSelected: (s) => setState(() => _service = s),
        ),
        const SizedBox(height: 12),
        if (_service.offersCharging) ...[
          TextField(
            key: const Key('charging-field'),
            controller: _charging,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            decoration: InputDecoration(labelText: Strings.chargingPriceLabel, errorText: _chargingError),
            onChanged: (_) => setState(() {}),
          ),
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton.icon(
              key: const Key('suggest-price'),
              onPressed: _suggesting ? null : _suggest,
              icon: const Icon(Icons.auto_awesome_outlined),
              label: const Text(Strings.suggestPrice),
            ),
          ),
          Text(Strings.socketLabel, style: theme.textTheme.labelLarge),
          const SizedBox(height: 4),
          Wrap(spacing: 8, children: [
            ChoiceChip(
              label: const Text(Strings.socket15),
              selected: _socket == '15A Household',
              onSelected: (_) => setState(() => _socket = '15A Household'),
            ),
            ChoiceChip(
              label: const Text(Strings.socket16),
              selected: _socket == '16A Heavy Duty',
              onSelected: (_) => setState(() => _socket = '16A Heavy Duty'),
            ),
          ]),
          const SizedBox(height: 12),
        ],
        if (_service.offersParking)
          TextField(
            key: const Key('parking-field'),
            controller: _parking,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            decoration: InputDecoration(labelText: Strings.parkingPriceLabel, errorText: _parkingError),
            onChanged: (_) => setState(() {}),
          ),
        if (_service == ServiceType.both) ...[
          const SizedBox(height: 12),
          TextField(
            key: const Key('overnight-field'),
            controller: _overnight,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            decoration: InputDecoration(labelText: Strings.overnightPriceLabel, errorText: _overnightError),
            onChanged: (_) => setState(() {}),
          ),
        ],
      ],
    );
  }

  Widget _photoStep(ThemeData theme) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(Strings.photoHint),
        const SizedBox(height: 12),
        if (_photo != null)
          ClipRRect(
            borderRadius: BorderRadius.circular(12),
            child: Image.memory(
              _photo!.bytes,
              height: 220,
              fit: BoxFit.cover,
              errorBuilder: (_, _, _) => const SizedBox(height: 120, child: Center(child: Icon(Icons.image_outlined, size: 48))),
            ),
          ),
        const SizedBox(height: 12),
        OutlinedButton.icon(
          key: const Key('take-photo'),
          style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(52)),
          onPressed: _uploading ? null : _takePhoto,
          icon: const Icon(Icons.photo_camera_outlined),
          label: Text(_photoUrl == null ? Strings.takePhoto : Strings.retakePhoto),
        ),
        if (_uploading)
          const Padding(
            padding: EdgeInsets.only(top: 12),
            child: Row(children: [
              SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)),
              SizedBox(width: 8),
              Text(Strings.uploadingPhoto),
            ]),
          ),
        if (_photoError != null)
          Padding(
            padding: const EdgeInsets.only(top: 12),
            child: Text(_photoError!, style: TextStyle(color: theme.colorScheme.error)),
          ),
      ],
    );
  }

  Widget _paid(ThemeData theme) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(Strings.upiHint),
        const SizedBox(height: 8),
        TextField(
          key: const Key('upi-field'),
          controller: _upi,
          autocorrect: false,
          keyboardType: TextInputType.emailAddress,
          decoration: InputDecoration(
            labelText: Strings.upiLabel,
            errorText: _upi.text.isNotEmpty && !_upiOk ? Strings.upiError : null,
          ),
          onChanged: (_) => setState(() {}),
        ),
        const SizedBox(height: 8),
        TextField(
          key: const Key('phone-field'),
          controller: _phone,
          keyboardType: TextInputType.phone,
          decoration: InputDecoration(labelText: Strings.phoneLabel, errorText: !_phoneOk ? Strings.phoneError : null),
          onChanged: (_) => setState(() {}),
        ),
      ],
    );
  }

  Widget _safety(ThemeData theme) {
    Widget box(String key, String text, bool value, void Function(bool) set) => CheckboxListTile(
          key: Key(key),
          controlAffinity: ListTileControlAffinity.leading,
          contentPadding: EdgeInsets.zero,
          value: value,
          onChanged: (v) => setState(() => set(v ?? false)),
          title: Text(text),
        );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (_service.offersCharging) ...[
          box('attest-socket', Strings.attestSocket, _okSocket, (v) => _okSocket = v),
          box('attest-mcb', Strings.attestMcb, _okMcb, (v) => _okMcb = v),
          box('attest-connection', Strings.attestConnection, _okConnection, (v) => _okConnection = v),
        ],
        if (_service.offersParking) box('attest-parking', Strings.attestParking, _okParking, (v) => _okParking = v),
      ],
    );
  }
}
