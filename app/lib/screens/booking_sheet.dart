import 'dart:async';

import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api/api_client.dart';
import '../api/models.dart';
import '../auth/session.dart';
import '../strings.dart';
import '../util/errors.dart';
import '../util/estimate.dart';
import '../util/money.dart';
import '../util/validators.dart';

/// The booking form: what, when, how long, which vehicle, and the Terms. Shown inside a modal sheet.
class BookingSheet extends StatefulWidget {
  const BookingSheet({
    super.key,
    required this.api,
    required this.listing,
    required this.session,
    required this.onBooked,
    required this.onOpenTerms,
    this.now = DateTime.now,
  });

  final ApiClient api;
  final Listing listing;
  final Session session;
  final void Function(Booking) onBooked;
  final VoidCallback onOpenTerms;
  final DateTime Function() now;

  @override
  State<BookingSheet> createState() => _BookingSheetState();
}

class _BookingSheetState extends State<BookingSheet> {
  late final List<ServiceType> _options = [
    ...switch (widget.listing.services) {
      ServiceType.both => [ServiceType.both, ServiceType.charging, ServiceType.parking],
      ServiceType.charging => [ServiceType.charging],
      ServiceType.parking => [ServiceType.parking],
      ServiceType.overnight => const <ServiceType>[], // never a place's service, only a booking's
    },
    if (widget.listing.overnightPaise > 0) ServiceType.overnight,
  ];
  late ServiceType _service = widget.listing.services;
  late DateTime _start = _nextFullHour(widget.now());
  double _hours = 1;
  List<Vehicle> _vehicles = const [];
  Vehicle? _vehicle;
  late final TextEditingController _reg = TextEditingController(text: widget.session.profile?.vehicleReg ?? '');
  bool _terms = false;
  bool _busy = false;
  String? _error;
  Booking? _booked;

  static DateTime _nextFullHour(DateTime now) => DateTime(now.year, now.month, now.day, now.hour + 1);

  /// The next 8 pm: when the overnight pass starts unless the driver picks another time.
  static DateTime _nextEvening(DateTime now) {
    final tonight = DateTime(now.year, now.month, now.day, 20);
    return tonight.isAfter(now) ? tonight : DateTime(now.year, now.month, now.day + 1, 20);
  }

  /// Switching to or from the pass resets the hours and start to sensible values for that kind of booking.
  void _select(ServiceType s) {
    if (s == _service) return;
    setState(() {
      final wasPass = _service == ServiceType.overnight;
      _service = s;
      if (s == ServiceType.overnight) {
        _hours = 10;
        _start = _nextEvening(widget.now());
      } else if (wasPass) {
        _hours = 1;
        _start = _nextFullHour(widget.now());
      }
    });
  }

  @override
  void initState() {
    super.initState();
    _loadVehicles();
  }

  @override
  void dispose() {
    _reg.dispose();
    super.dispose();
  }

  Future<void> _loadVehicles() async {
    try {
      final vehicles = await widget.api.vehicles();
      if (!mounted) return;
      final saved = widget.session.profile?.evModel;
      setState(() {
        _vehicles = vehicles;
        _vehicle = vehicles.where((v) => v.modelName == saved).firstOrNull;
      });
    } on Object {
      // The EV is optional (it only powers the range estimate), so a failed load is not worth a message.
    }
  }

  bool get _canConfirm => _terms && isVehicleReg(_reg.text) && !_busy;

  String _serviceLabel(ServiceType s) => switch (s) {
        ServiceType.both => Strings.serviceBoth,
        ServiceType.charging => Strings.serviceCharging,
        ServiceType.parking => Strings.serviceParking,
        ServiceType.overnight => Strings.serviceOvernight,
      };

  String _summary() {
    final amount = rupees(bookingAmountPaise(widget.listing, _service, _hours));
    final v = _vehicle;
    if (v != null && _service.offersCharging) {
      final e = chargeEstimate(v, _hours);
      return Strings.estimateLine(e.rangeKm.round(), e.batteryPercent.round(), amount);
    }
    return Strings.totalLine(amount);
  }

  Future<void> _pickStart() async {
    final now = widget.now();
    final date = await showDatePicker(
      context: context,
      initialDate: _start,
      firstDate: DateTime(now.year, now.month, now.day),
      lastDate: now.add(const Duration(days: 14)),
    );
    if (date == null || !mounted) return;
    final time = await showTimePicker(context: context, initialTime: TimeOfDay.fromDateTime(_start));
    if (time == null || !mounted) return;
    final picked = DateTime(date.year, date.month, date.day, time.hour, time.minute);
    if (picked.isBefore(now.subtract(const Duration(minutes: 5)))) {
      setState(() => _error = Strings.pickFuture);
      return;
    }
    setState(() {
      _start = picked;
      _error = null;
    });
  }

  Future<void> _confirm() async {
    if (_busy) return;
    final reg = normalizeVehicleReg(_reg.text);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final booking = await widget.api.book(
        listingId: widget.listing.id,
        service: _service,
        startAt: _start,
        hours: _hours,
        vehicleReg: reg,
      );
      _saveProfile(reg);
      if (mounted) setState(() => _booked = booking);
    } on Object catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  /// Remembers the plate and EV for next time. Best effort: the booking already succeeded.
  void _saveProfile(String reg) {
    final p = widget.session.profile;
    final model = _vehicle?.modelName;
    final regChanged = p?.vehicleReg != reg;
    final modelChanged = model != null && p?.evModel != model;
    if (!regChanged && !modelChanged) return;
    unawaited(widget.api
        .updateMe(vehicleReg: regChanged ? reg : null, evModel: modelChanged ? model : null)
        .then(widget.session.updateProfile)
        .catchError((Object _) {}));
  }

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: _booked == null ? _form(context) : _confirmation(context),
    );
  }

  Widget _confirmation(BuildContext context) {
    final theme = Theme.of(context);
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(Icons.check_circle, size: 56, color: theme.colorScheme.primary),
        const SizedBox(height: 8),
        Text(Strings.bookedTitle, style: theme.textTheme.headlineSmall),
        const SizedBox(height: 8),
        // The server's amount, never one recomputed here.
        Text(Strings.bookedBody(rupees(_booked!.amountPaise)), textAlign: TextAlign.center),
        const SizedBox(height: 16),
        FilledButton(onPressed: () => widget.onBooked(_booked!), child: const Text(Strings.done)),
      ],
    );
  }

  Widget _form(BuildContext context) {
    final theme = Theme.of(context);
    final regText = _reg.text;
    final regInvalid = regText.isNotEmpty && !isVehicleReg(regText);
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(widget.listing.title, style: theme.textTheme.titleLarge),
        const SizedBox(height: 12),
        if (_options.length > 1)
          Wrap(
            spacing: 8,
            children: [
              for (final s in _options)
                ChoiceChip(label: Text(_serviceLabel(s)), selected: _service == s, onSelected: (_) => _select(s)),
            ],
          )
        else
          Text(_serviceLabel(_service), style: theme.textTheme.titleMedium),
        ListTile(
          contentPadding: EdgeInsets.zero,
          title: const Text(Strings.startLabel),
          subtitle: Text(DateFormat('EEE d MMM, h:mm a').format(_start)),
          trailing: const Icon(Icons.edit_calendar_outlined),
          onTap: _pickStart,
        ),
        Text('${Strings.durationLabel}: ${Strings.hoursText(_hours)}'),
        Slider(
          value: _hours,
          min: _service == ServiceType.overnight ? 8 : 1,
          max: _service == ServiceType.overnight ? 12 : 6,
          divisions: _service == ServiceType.overnight ? 8 : 10,
          label: Strings.hoursText(_hours),
          semanticFormatterCallback: Strings.hoursText,
          onChanged: (v) => setState(() => _hours = v),
        ),
        if (_service.offersCharging && _vehicles.isNotEmpty) ...[
          DropdownButtonFormField<Vehicle>(
            key: const Key('vehicle-field'),
            initialValue: _vehicle,
            isExpanded: true,
            decoration: const InputDecoration(labelText: Strings.vehicleLabel),
            items: [for (final v in _vehicles) DropdownMenuItem(value: v, child: Text(v.modelName, overflow: TextOverflow.ellipsis))],
            onChanged: (v) => setState(() => _vehicle = v),
          ),
          const SizedBox(height: 12),
        ],
        TextField(
          key: const Key('reg-field'),
          controller: _reg,
          textCapitalization: TextCapitalization.characters,
          decoration: InputDecoration(labelText: Strings.regLabel, errorText: regInvalid ? Strings.regError : null),
          onChanged: (_) => setState(() {}),
        ),
        const SizedBox(height: 12),
        Text(_summary(), style: theme.textTheme.titleMedium),
        Row(
          children: [
            Checkbox(key: const Key('terms-check'), value: _terms, onChanged: (v) => setState(() => _terms = v ?? false)),
            const Expanded(child: Text(Strings.agreeTerms)),
            TextButton(onPressed: widget.onOpenTerms, child: const Text(Strings.viewTerms)),
          ],
        ),
        if (_error != null)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Text(_error!, style: TextStyle(color: theme.colorScheme.error)),
          ),
        FilledButton(
          key: const Key('confirm'),
          style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
          onPressed: _canConfirm ? _confirm : null,
          child: _busy
              ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
              : const Text(Strings.confirmBooking),
        ),
      ],
    );
  }
}
