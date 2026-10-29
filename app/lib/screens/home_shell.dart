import 'package:flutter/material.dart';

import '../api/api_client.dart';
import '../api/models.dart';
import '../auth/session.dart';
import '../strings.dart';
import '../util/location.dart';
import '../util/photo_upload.dart';
import '../util/platform_actions.dart';
import 'bookings.dart';
import 'explore.dart';
import 'host_home.dart';
import 'host_onboarding.dart';
import 'station.dart';

/// The signed-in app: four tabs sharing one API client.
class HomeShell extends StatefulWidget {
  const HomeShell({
    super.key,
    required this.api,
    required this.location,
    required this.session,
    this.pickPhoto = pickPhotoFromCamera,
    this.pinPicker = mapPinPicker,
  });

  final ApiClient api;
  final Session session;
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
    if (index == 2) _hostRefresh.value++; // show new bookings on the host's places
  }

  void _open(Listing listing) {
    Navigator.of(context).push(MaterialPageRoute<void>(
      builder: (_) => StationScreen(
        api: widget.api,
        listing: listing,
        session: widget.session,
        // Task 10 replaces this with the real Terms screen.
        onOpenTerms: () => ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text(Strings.comingSoon))),
        // Back to the shell on the Bookings tab, where the payment details live.
        onBooked: (_) {
          Navigator.of(context).pop();
          _goTo(1);
        },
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
          BookingsScreen(api: widget.api, launch: launchExternal, copy: copyToClipboard, refresh: _bookingsRefresh),
          HostHomeScreen(
            api: widget.api,
            location: widget.location,
            pickPhoto: widget.pickPhoto,
            pinPicker: widget.pinPicker,
            refresh: _hostRefresh,
          ),
          const _Soon(Strings.tabProfile),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _index,
        onDestinationSelected: _goTo,
        destinations: const [
          NavigationDestination(icon: Icon(Icons.explore_outlined), selectedIcon: Icon(Icons.explore), label: Strings.tabExplore),
          NavigationDestination(icon: Icon(Icons.event_outlined), selectedIcon: Icon(Icons.event), label: Strings.tabBookings),
          NavigationDestination(icon: Icon(Icons.storefront_outlined), selectedIcon: Icon(Icons.storefront), label: Strings.tabHost),
          NavigationDestination(icon: Icon(Icons.person_outline), selectedIcon: Icon(Icons.person), label: Strings.tabProfile),
        ],
      ),
    );
  }
}

class _Soon extends StatelessWidget {
  const _Soon(this.title);

  final String title;

  @override
  Widget build(BuildContext context) => SafeArea(child: Center(child: Text('$title · ${Strings.comingSoon}')));
}
