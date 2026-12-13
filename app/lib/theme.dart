import 'package:flutter/material.dart';

/// Exactly three colours per mode: background, ink and one accent. Every other shade is a blend of those three.
// EV green, the shared look of the big Indian EV charging apps (dark mode neon, light mode deep enough for white text).
const volt = Color(0xFF22D37A);
const _darkPalette = (bg: Color(0xFF0B0D10), ink: Color(0xFFF2F4F5), accent: volt);
const _lightPalette = (bg: Color(0xFFFFFFFF), ink: Color(0xFF101828), accent: Color(0xFF0A8A4E));

ThemeData buildTheme(Brightness brightness) {
  final dark = brightness == Brightness.dark;
  final (:bg, :ink, :accent) = dark ? _darkPalette : _lightPalette;
  Color mix(double t) => Color.lerp(bg, ink, t)!;
  Color tint(double t) => Color.lerp(bg, accent, t)!;
  // No separate red: errors use ink on a faint ink wash, and their words and icons carry the meaning.
  final scheme = ColorScheme(
    brightness: brightness,
    primary: accent,
    onPrimary: bg,
    primaryContainer: tint(0.18),
    onPrimaryContainer: ink,
    secondary: accent,
    onSecondary: bg,
    secondaryContainer: tint(0.18),
    onSecondaryContainer: ink,
    tertiary: accent,
    onTertiary: bg,
    tertiaryContainer: tint(0.18),
    onTertiaryContainer: ink,
    error: ink,
    onError: bg,
    errorContainer: mix(0.12),
    onErrorContainer: ink,
    surface: bg,
    onSurface: ink,
    onSurfaceVariant: mix(0.65),
    surfaceContainerLowest: bg,
    surfaceContainerLow: mix(0.03),
    surfaceContainer: mix(0.06),
    surfaceContainerHigh: mix(0.09),
    surfaceContainerHighest: mix(0.12),
    surfaceTint: Colors.transparent,
    outline: mix(0.4),
    outlineVariant: mix(0.14),
    shadow: Colors.black,
    scrim: Colors.black,
    inverseSurface: ink,
    onInverseSurface: bg,
    inversePrimary: accent,
  );

  final base = ThemeData(colorScheme: scheme, useMaterial3: true);
  final text = base.textTheme.copyWith(
    headlineLarge: base.textTheme.headlineLarge?.copyWith(fontWeight: FontWeight.w800, letterSpacing: -1),
    headlineMedium: base.textTheme.headlineMedium?.copyWith(fontWeight: FontWeight.w800, letterSpacing: -0.8),
    headlineSmall: base.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w700, letterSpacing: -0.5),
    titleLarge: base.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w700, letterSpacing: -0.3),
    titleMedium: base.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700),
    labelLarge: base.textTheme.labelLarge?.copyWith(fontWeight: FontWeight.w700, letterSpacing: 0.2),
  );
  final pill = RoundedRectangleBorder(borderRadius: BorderRadius.circular(100));
  // Rounded rectangles, not pills: the calmer, more serious shape the big EV apps use for actions.
  final button = RoundedRectangleBorder(borderRadius: BorderRadius.circular(14));
  const buttonSize = Size(64, 54);
  // Light mode: white cards lifted by a soft shadow off a pale grey page. Dark mode: shadows don't show, so a hairline border.
  final page = dark ? scheme.surface : mix(0.035);

  return base.copyWith(
    textTheme: text,
    scaffoldBackgroundColor: page,
    splashFactory: InkSparkle.splashFactory,
    pageTransitionsTheme: const PageTransitionsTheme(builders: {
      TargetPlatform.android: PredictiveBackPageTransitionsBuilder(),
    }),
    appBarTheme: AppBarTheme(
      backgroundColor: page,
      surfaceTintColor: Colors.transparent,
      scrolledUnderElevation: 0,
      centerTitle: false,
      titleTextStyle: text.titleLarge?.copyWith(color: scheme.onSurface),
    ),
    cardTheme: CardThemeData(
      elevation: dark ? 0 : 3,
      shadowColor: Colors.black.withValues(alpha: 0.35),
      color: dark ? scheme.surfaceContainerLow : scheme.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(20),
        side: dark ? BorderSide(color: scheme.outlineVariant) : BorderSide.none,
      ),
    ),
    navigationBarTheme: NavigationBarThemeData(
      height: 72,
      elevation: 0,
      backgroundColor: dark ? scheme.surfaceContainerLow : scheme.surface,
      surfaceTintColor: Colors.transparent,
      indicatorColor: scheme.primaryContainer,
      indicatorShape: pill,
      iconTheme: WidgetStateProperty.resolveWith((s) =>
          IconThemeData(color: s.contains(WidgetState.selected) ? scheme.primary : scheme.onSurfaceVariant)),
      labelTextStyle: WidgetStateProperty.resolveWith((s) => text.labelMedium?.copyWith(
            fontWeight: s.contains(WidgetState.selected) ? FontWeight.w800 : FontWeight.w500,
            color: s.contains(WidgetState.selected) ? scheme.onSurface : scheme.onSurfaceVariant,
          )),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(minimumSize: buttonSize, shape: button, textStyle: text.labelLarge),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: buttonSize,
        shape: button,
        textStyle: text.labelLarge,
        side: BorderSide(color: scheme.outlineVariant, width: 1.5),
      ),
    ),
    textButtonTheme: TextButtonThemeData(style: TextButton.styleFrom(shape: button, textStyle: text.labelLarge)),
    chipTheme: ChipThemeData(
      shape: pill,
      side: BorderSide(color: scheme.outlineVariant),
      backgroundColor: dark ? scheme.surfaceContainerLow : scheme.surface,
      selectedColor: scheme.primary,
      checkmarkColor: scheme.onPrimary,
      labelStyle: text.labelLarge,
      secondaryLabelStyle: text.labelLarge?.copyWith(color: scheme.onPrimary),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: scheme.surfaceContainer,
      contentPadding: const EdgeInsets.symmetric(horizontal: 18, vertical: 18),
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: BorderSide.none),
      enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: BorderSide.none),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(16),
        borderSide: BorderSide(color: scheme.primary, width: 2),
      ),
    ),
    bottomSheetTheme: BottomSheetThemeData(
      backgroundColor: scheme.surfaceContainerLow,
      surfaceTintColor: Colors.transparent,
      showDragHandle: true,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(32))),
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: scheme.surfaceContainerLow,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(28)),
    ),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
    ),
    listTileTheme: ListTileThemeData(shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16))),
    dividerTheme: DividerThemeData(color: scheme.outlineVariant, thickness: 1, space: 1),
    progressIndicatorTheme: ProgressIndicatorThemeData(color: scheme.primary, strokeCap: StrokeCap.round),
  );
}
