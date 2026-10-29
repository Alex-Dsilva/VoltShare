import 'package:flutter/material.dart';

import '../api/api_client.dart';
import '../api/models.dart';
import '../strings.dart';
import '../util/location.dart';
import 'explore.dart';

/// The signed-in app: four tabs sharing one API client.
class HomeShell extends StatefulWidget {
  const HomeShell({super.key, required this.api, required this.location});

  final ApiClient api;
  final LocationService location;

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _index = 0;

  void _open(Listing listing) {
    Navigator.of(context).push(MaterialPageRoute<void>(
      builder: (_) => Scaffold(appBar: AppBar(title: Text(listing.title))),
    ));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: IndexedStack(
        index: _index,
        children: [
          ExploreScreen(api: widget.api, location: widget.location, onOpen: _open),
          const _Soon(Strings.tabBookings),
          const _Soon(Strings.tabHost),
          const _Soon(Strings.tabProfile),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _index,
        onDestinationSelected: (i) => setState(() => _index = i),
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
