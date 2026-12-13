import 'dart:async';

import 'package:flutter/material.dart';

import '../api/api_client.dart';
import '../api/models.dart';
import '../auth/auth_service.dart';
import '../auth/session.dart';
import '../strings.dart';
import '../util/location.dart';
import '../util/photo_upload.dart';
import '../util/platform_actions.dart';
import '../notify/notifier.dart';
import '../util/money.dart';
import 'package:latlong2/latlong.dart';
import 'bookings.dart';
import 'charging_session.dart';
import 'drive.dart';
import 'navigation.dart';
import 'pay_sheet.dart';
import 'explore.dart';
import 'host_home.dart';
import 'host_onboarding.dart';
import 'legal.dart';
import 'profile.dart';
import 'station.dart';

/// The signed-in app: five tabs sharing one API client.
class HomeShell extends StatefulWidget {
  const HomeShell({
    super.key,
    required this.api,
    required this.location,
    required this.session,
    required this.auth,
    this.pickPhoto = pickPhotoFromCamera,
    this.pinPicker = mapPinPicker,
  });

  final ApiClient api;
  final Session session;
  final AuthService auth;
  final LocationService location;
  final Future<PickedPhoto?> Function() pickPhoto;
  final PinPicker pinPicker;

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _index = 0;
  final _bookingsRefresh = ValueNotifier<int>(0);
  final _hostRefresh = ValueNotifier<int>(0);

  @override
  void dispose() {
    _bookingsRefresh.dispose();
    _hostRefresh.dispose();
    super.dispose();
  }

  void _goTo(int index) {
    setState(() => _index = index);
    if (index == 1) _bookingsRefresh.value++; // show the latest bookings and payment state
    if (index == 3) _hostRefresh.value++; // show new bookings on the host's places
  }

  void _navigate(LatLng to, String title) {
    Navigator.of(context).push(MaterialPageRoute<void>(
      builder: (_) => NavigationScreen(destination: to, title: title, location: widget.location, api: widget.api, session: widget.session),
    ));
  }

  void _charge(Booking b) {
    Navigator.of(context).push(MaterialPageRoute<void>(
      builder: (_) => ChargingSessionScreen(api: widget.api, session: widget.session, booking: b, launch: launchExternal),
    ));
  }

  /// Straight after booking: confirm by notification and open the payment step, so paying is never a hunt.
  Future<void> _afterBooking(Booking b) async {
    unawaited(Notifier.instance.bookingConfirmed(bookingId: b.id, place: b.listingTitle, amount: rupees(b.amountPaise), startsAt: b.startAt));
    if (b.payment == null) return;
    await showPaySheet(context, api: widget.api, booking: b, launch: launchExternal, copy: copyToClipboard);
    _bookingsRefresh.value++;
  }

  void _open(Listing listing) {
    Navigator.of(context).push(MaterialPageRoute<void>(
      builder: (_) => StationScreen(
        api: widget.api,
        listing: listing,
        session: widget.session,
        onOpenTerms: () => Navigator.of(context).push(MaterialPageRoute<void>(
          builder: (_) => const LegalScreen(title: Strings.termsTitle, body: Strings.termsBody),
        )),
        // Back to the shell on the Bookings tab, where the payment details live.
        onBooked: (booking) {
          Navigator.of(context).pop();
          _goTo(1);
          _afterBooking(booking);
        },
        onNavigate: () => _navigate(LatLng(listing.latitude, listing.longitude), listing.title),
      ),
    ));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: IndexedStack(
        index: _index,
        children: [
          ExploreScreen(api: widget.api, location: widget.location, onOpen: _open),
          BookingsScreen(
            api: widget.api,
            launch: launchExternal,
            copy: copyToClipboard,
            refresh: _bookingsRefresh,
            onNavigate: (b) => _navigate(LatLng(b.latitude, b.longitude), b.listingTitle),
            onCharge: _charge,
          ),
          DriveScreen(api: widget.api, session: widget.session, location: widget.location),
          HostHomeScreen(
            api: widget.api,
            location: widget.location,
            pickPhoto: widget.pickPhoto,
            pinPicker: widget.pinPicker,
            refresh: _hostRefresh,
          ),
          ProfileScreen(session: widget.session, api: widget.api, auth: widget.auth),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _index,
        onDestinationSelected: _goTo,
        destinations: const [
          NavigationDestination(icon: Icon(Icons.explore_outlined), selectedIcon: Icon(Icons.explore), label: Strings.tabExplore),
          NavigationDestination(icon: Icon(Icons.event_outlined), selectedIcon: Icon(Icons.event), label: Strings.tabBookings),
          NavigationDestination(icon: Icon(Icons.battery_5_bar_outlined), selectedIcon: Icon(Icons.battery_charging_full), label: Strings.tabDrive),
          NavigationDestination(icon: Icon(Icons.storefront_outlined), selectedIcon: Icon(Icons.storefront), label: Strings.tabHost),
          NavigationDestination(icon: Icon(Icons.person_outline), selectedIcon: Icon(Icons.person), label: Strings.tabProfile),
        ],
      ),
    );
  }
}
