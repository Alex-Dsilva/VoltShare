import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';

import '../config.dart';

const mapCredit = '© OpenStreetMap contributors';

// Desaturated and slightly lifted, for the calm grey basemap look of the big EV apps without a paid tile key.
const _muted = ColorFilter.matrix(<double>[
  0.55, 0.40, 0.05, 0, 18, //
  0.15, 0.80, 0.05, 0, 18, //
  0.15, 0.40, 0.45, 0, 18, //
  0, 0, 0, 1, 0,
]);

/// OpenStreetMap tiles, toned down by day and inverted to a dark map at night.
// shortcut: OpenStreetMap's public tile server is for light use only (CARTO now needs a key); move to a keyed provider (MapTiler, Stadia, CARTO) before real traffic.
Widget stationTiles(BuildContext context) {
  final dark = Theme.of(context).brightness == Brightness.dark;
  return TileLayer(
    urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    userAgentPackageName: appPackageName,
    tileBuilder: dark ? darkModeTileBuilder : (context, tile, _) => ColorFiltered(colorFilter: _muted, child: tile),
  );
}

/// A map pin drawn like a real one: shaded teardrop, white rim, ground shadow, white disc with the glyph.
/// Put it in a [Marker] with `alignment: Alignment.topCenter` so the tip sits on the point.
class StationPin extends StatelessWidget {
  const StationPin({super.key, required this.color, this.icon = Icons.bolt});

  static const width = 40.0;
  static const height = 52.0;

  final Color color;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: width,
      height: height,
      child: CustomPaint(
        painter: _PinPainter(color),
        child: Align(
          alignment: const Alignment(0, -0.52),
          child: Icon(icon, size: 18, color: color),
        ),
      ),
    );
  }
}

class _PinPainter extends CustomPainter {
  _PinPainter(this.color);

  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final cx = size.width / 2;
    final r = size.width / 2 - 2;
    final cy = r + 2;
    final tipY = size.height - 4;

    // Soft contact shadow where the tip meets the ground.
    canvas.drawOval(
      Rect.fromCenter(center: Offset(cx, tipY), width: r * 1.1, height: 6),
      Paint()
        ..color = Colors.black.withValues(alpha: 0.3)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 2.5),
    );

    final body = Path()
      ..moveTo(cx, tipY)
      ..cubicTo(cx - r * 0.35, tipY - r * 0.55, cx - r, cy + r * 0.65, cx - r, cy)
      ..arcToPoint(Offset(cx + r, cy), radius: Radius.circular(r))
      ..cubicTo(cx + r, cy + r * 0.65, cx + r * 0.35, tipY - r * 0.55, cx, tipY)
      ..close();

    canvas.drawShadow(body, Colors.black, 3, false);
    final hsl = HSLColor.fromColor(color);
    canvas.drawPath(
      body,
      Paint()
        ..shader = LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [
            hsl.withLightness((hsl.lightness + 0.12).clamp(0, 1)).toColor(),
            hsl.withLightness((hsl.lightness - 0.12).clamp(0, 1)).toColor(),
          ],
        ).createShader(Offset.zero & size),
    );
    canvas.drawPath(
      body,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.5
        ..color = Colors.white,
    );
    canvas.drawCircle(Offset(cx, cy), r * 0.62, Paint()..color = Colors.white);
  }

  @override
  bool shouldRepaint(_PinPainter old) => old.color != color;
}
