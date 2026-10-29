/// Every user-visible string lives here so a translation can replace this one file later.
class Strings {
  static const appName = 'AmpPark';

  // Sign-in
  static const signInTagline = 'Find and share EV charging and parking.';
  static const signInWithGoogle = 'Continue with Google';
  static const continueAsDev = 'Continue as developer';

  // Navigation
  static const tabExplore = 'Explore';
  static const tabBookings = 'Bookings';
  static const tabHost = 'Host';
  static const tabProfile = 'Profile';
  static const comingSoon = 'Coming soon';

  // Explore
  static const filterBoth = 'Both';
  static const filterCharging = 'Charging';
  static const filterParking = 'Parking';
  static const showMap = 'Show map';
  static const showList = 'Show list';
  static const retry = 'Try again';
  static const emptyStations = 'No stations found nearby.';
  static const locationHint =
      'Location is off, so we’re showing stations near Bengaluru. Turn on location to see stations near you.';
  static String chargingRate(String amount) => '$amount/hr charging';
  static String parkingRate(String amount) => '$amount/hr parking';
  static String kmAway(double km) => '${km.toStringAsFixed(1)} km away';
  static String reliablePercent(int percent) => '$percent% reliable';

  // Error messages (see util/errors.dart)
  static const errGeneric = 'Something went wrong. Please try again.';
  static const errOffline = 'Can’t reach AmpPark. Check your connection and try again.';
  static const errUnauthorized = 'Your session has expired. Please sign in again.';
  static const errInvalidInput = 'Please check what you entered and try again.';
  static const errNotFound = 'We couldn’t find that. It may have been removed.';
  static const errRateLimited = 'You’re doing that too often. Please wait a little and try again.';
  static const errSlotTaken = 'Someone just booked that time. Please pick another slot.';
  static const errTooManyActive = 'You already have 3 active bookings. Finish or cancel one first.';
  static const errListingUnavailable = 'This place isn’t taking bookings right now.';
  static const errOwnListing = 'You can’t do that with your own place.';
  static const errServiceNotOffered = 'This place doesn’t offer that service.';
  static const errCannotCheckIn = 'Check-in isn’t open for this booking right now.';
  static const errCannotCancel = 'This booking can’t be cancelled any more. Please contact the host.';
  static const errNotPayable = 'This booking can’t be marked as paid.';
  static const errAlreadyReported = 'You already reported this place recently. Thanks!';
  static const errTooManyListings = 'You’ve reached the limit of 10 places.';
  static const errUploadsNotConfigured = 'Photo upload isn’t available yet. Please try again later.';
}
