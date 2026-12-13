import 'package:flutter/material.dart';

import '../api/models.dart';
import '../util/service_icons.dart';

/// A large tappable tile, icon over label. The selected one also shows a check, so it never relies on colour alone.
class ServiceTile extends StatelessWidget {
  const ServiceTile({super.key, required this.service, required this.label, required this.selected, required this.onTap});

  final ServiceType service;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final radius = BorderRadius.circular(20);
    return Semantics(
      button: true,
      selected: selected,
      label: label,
      excludeSemantics: true,
      onTap: onTap,
      child: Material(
        color: selected ? scheme.primaryContainer : scheme.surfaceContainerLow,
        shape: RoundedRectangleBorder(
          borderRadius: radius,
          side: BorderSide(color: selected ? scheme.primary : scheme.outlineVariant, width: selected ? 2 : 1),
        ),
        child: InkWell(
          borderRadius: radius,
          onTap: onTap,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 72),
            child: Padding(
              padding: const EdgeInsets.all(8),
              child: Stack(
                alignment: Alignment.center,
                children: [
                  Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(serviceIcon(service), size: 32),
                      const SizedBox(height: 4),
                      Text(label, textAlign: TextAlign.center, maxLines: 2, overflow: TextOverflow.ellipsis),
                    ],
                  ),
                  if (selected) Positioned(top: 0, right: 0, child: Icon(Icons.check_circle, size: 18, color: scheme.primary)),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// The choices as tiles: up to three in one row, four as two by two.
class ServiceTiles extends StatelessWidget {
  const ServiceTiles({super.key, required this.options, required this.selected, required this.onSelected});

  final List<(ServiceType, String)> options;
  final ServiceType selected;
  final ValueChanged<ServiceType> onSelected;

  @override
  Widget build(BuildContext context) {
    final columns = options.length <= 3 ? options.length : 2;
    return Column(
      children: [
        for (var i = 0; i < options.length; i += columns)
          Padding(
            padding: EdgeInsets.only(top: i == 0 ? 0 : 8),
            child: IntrinsicHeight(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  for (var j = i; j < i + columns; j++) ...[
                    if (j > i) const SizedBox(width: 8),
                    Expanded(
                      child: j < options.length
                          ? ServiceTile(
                              service: options[j].$1,
                              label: options[j].$2,
                              selected: selected == options[j].$1,
                              onTap: () => onSelected(options[j].$1),
                            )
                          : const SizedBox(),
                    ),
                  ],
                ],
              ),
            ),
          ),
      ],
    );
  }
}
