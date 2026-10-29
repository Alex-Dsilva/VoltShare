/// Every user-visible string lives here so a translation can replace this one file later.
class Strings {
  static const appName = 'AmpPark';

  // Sign-in
  static const signInTagline = 'Find and share EV charging and parking.';
  static const signInWithGoogle = 'Continue with Google';
  static const signInSpoken = 'Welcome to $appName. $signInTagline Tap $signInWithGoogle to start.';
  static const continueAsDev = 'Continue as developer';

  static const listen = 'Listen';
  static const stopListening = 'Stop';

  // Navigation
  static const tabExplore = 'Explore';
  static const tabBookings = 'Bookings';
  static const tabHost = 'Host';
  static const tabProfile = 'Profile';
  static const comingSoon = 'Coming soon';

  // Station
  static const bookButton = 'Book';
  static const notTakingBookings = 'This place isn’t taking bookings right now.';
  static const yourOwnPlace = 'This is your place.';
  static const hostConfirmedSafety = 'Host confirmed: earthed socket, MCB/RCCB protection, weatherproof.';
  static const recentReports = 'Recent reports';
  static const noReports = 'No reports yet.';
  static const reportWorking = 'Working';
  static const reportBusy = 'Busy';
  static const reportPowerCut = 'No electricity';
  static const reportBrokenSocket = 'Broken socket';
  static const reportPhantom = 'Phantom location';
  static const reportButton = 'Report this place';
  static const reportPrompt = 'What did you find at this place?';
  static const reportThanks = 'Thanks! Your report helps other drivers.';

  // Booking
  static const serviceBoth = 'Charging + parking';
  static const serviceCharging = 'Charging only';
  static const serviceParking = 'Parking only';
  static const serviceOvernight = 'Overnight pass';
  static String overnightRate(String amount) => '$amount overnight pass';
  static const overnightPriceLabel = 'Overnight pass price per night (₹), empty for none';
  static const overnightLimit = 'The overnight pass must be between ₹150 and ₹300 per night.';
  static const startLabel = 'Start';
  static const durationLabel = 'How long';
  static String hoursText(double h) => h == h.roundToDouble() ? '${h.toInt()} h' : '$h h';
  static const vehicleLabel = 'Your EV (optional)';
  static const regLabel = 'Vehicle registration number';
  static const regError = 'Enter a valid number plate, for example KA01EV1234.';
  static const agreeTerms = 'I agree to the Terms';
  static const viewTerms = 'View terms';
  static const waiverBanner =
      'This is a peer-to-peer community listing. Hosts provide socket access “as-is”. '
      'The platform and host assume no liability for grid voltage drops or slow charging speeds.';
  static const feeLabel = 'Facility usage & short-term parking licence fee';
  static String estimateLine(int km, int percent) => '+$km km · +$percent%';
  static String totalLine(String amount) => '$feeLabel: $amount';
  static const confirmBooking = 'Confirm booking';
  static const pickFuture = 'Pick a time in the future.';
  static const bookedTitle = 'Booked!';
  static String bookedBody(String amount) =>
      'Pay the host $amount by UPI. This is the facility usage & short-term parking licence fee. You’ll find the payment details under Bookings.';
  static const done = 'Done';

  // Bookings
  static const bookingsTitle = 'Your bookings';
  static const upcoming = 'Upcoming';
  static const past = 'Past';
  static const noBookings = 'No bookings yet. Find a place on the Explore tab.';
  static const payHost = 'Pay host';
  static const copyUpiId = 'Copy UPI ID';
  static const imHere = 'I’m here';
  static const cancelBooking = 'Cancel booking';
  static const cancelConfirmTitle = 'Cancel this booking?';
  static const yesCancel = 'Yes, cancel';
  static const keepBooking = 'Keep booking';
  static const hostConfirmedPayment = 'Host confirmed payment';
  static const hostNoUpi = 'This host has not added a UPI ID yet. Call the host to arrange payment.';
  static String hostPhoneLabel(String phone) => 'Host phone: $phone';
  static String upiNotOpened(String vpa) => 'Couldn’t open a UPI app. UPI ID copied: $vpa';
  static String upiCopied(String vpa) => 'UPI ID copied: $vpa';
  static const statusConfirmed = 'Confirmed';
  static const statusCheckedIn = 'Checked in';
  static const statusCompleted = 'Completed';
  static const statusNoShow = 'No-show';
  static const statusCancelled = 'Cancelled';

  // Profile and legal
  static const profileTitle = 'Profile';
  static const fullNameLabel = 'Name';
  static const nameError = 'Enter a name of up to 80 characters.';
  static const evModelLabel = 'Your EV model';
  static const saveProfile = 'Save changes';
  static const profileSaved = 'Saved.';
  static const profileLoadFailed = 'We couldn’t load your profile.';
  static const signOut = 'Sign out';
  static const termsTitle = 'Terms of use';
  static const privacyTitle = 'Privacy policy';
  static const grievanceTitle = 'Help and grievance';
  static const deleteAccount = 'Delete my account';
  static const deleteTitle = 'Delete your account?';
  static const deleteBody =
      'This deletes your profile, your places and your contact details. Bookings and reports stay, with your personal details removed. This cannot be undone.';
  static const deleteTypePrompt = 'Type DELETE to confirm';
  static const deleteWord = 'DELETE';
  static const deleteConfirm = 'Delete';
  static const accountDeleted = 'Your account was deleted.';

  static const legalPlaceholder = 'PLACEHOLDER - NOT LEGAL ADVICE - REPLACE BEFORE LAUNCH';
  static const termsBody = '$legalPlaceholder\n\n'
      'AmpPark connects people who need EV charging or parking with people who offer it. AmpPark is an intermediary: the host provides the socket or the space, the driver uses it, and AmpPark is not a party to that arrangement.\n\n'
      'Hosts are responsible for their premises, for the electrical safety of their socket, and for having the right to let the space and to allow charging from their electricity connection.\n\n'
      'Drivers pay hosts directly by UPI. AmpPark does not handle the money and cannot refund it.\n\n'
      '(These terms are a draft and must be written and reviewed by a lawyer before launch.)';
  static const privacyBody = '$legalPlaceholder\n\n'
      'AmpPark collects your Google account name and email, your location while you use the app, photos you upload of your socket or parking space, your vehicle registration number, your UPI ID and phone number if you give them, and your bookings and reports.\n\n'
      'Hosts can see the vehicle registration number of drivers who book them. Drivers can see a host’s UPI ID and phone number only for a live booking.\n\n'
      'You can delete your account in the app. Your personal details are removed; bookings and reports stay, without your details, so other people’s history and station reliability keep working.\n\n'
      '(This policy is a draft and must be written and reviewed by a lawyer before launch.)';
  static const grievanceBody = '$legalPlaceholder\n\n'
      'Grievance officer: [name to be added]\n'
      'Email: [address to be added]\n\n'
      'We acknowledge complaints within 48 hours and aim to resolve them within one month.';


  // Host home
  static const hostTitle = 'Your places';
  static const earningsReceived = 'Received today';
  static const earningsWaiting = 'Waiting for payment';
  static const availableNow = 'Available now';
  static const pingNow = 'Ping now';
  static String lastChecked(String when) => 'Last checked: $when';
  static const neverChecked = 'Never checked';
  static const editPrices = 'Edit prices';
  static const savePrices = 'Save';
  static const cancelAction = 'Cancel';
  static const markReceived = 'Mark received';
  static const received = 'Received';
  static const hostBookingsTitle = 'Bookings on your places';
  static const noHostBookings = 'No bookings yet.';
  static String vehicleLine(String reg) => 'Vehicle: $reg';
  static const listAnotherPlace = 'List another place';

  // Host onboarding
  static const onboardTitle = 'List your place';
  static const stepWhere = 'Where is it?';
  static const stepWhat = 'What do you offer?';
  static const stepPhoto = 'Add a photo';
  static const stepPaid = 'How do you get paid?';
  static const stepSafety = 'Safety check';
  static const stillNeeded = 'Still needed';
  static const missingName = 'name of your place';
  static const missingPin = 'pin on the map';
  static const missingPhoto = 'photo of your place';
  static const missingUpi = 'your UPI ID';
  static const missingSafety = 'safety boxes';
  static const placeNameLabel = 'Name of your place';
  static const landmarkLabel = 'Landmark (optional)';
  static const addressLabel = 'Address (optional)';
  static const pinHint = 'Tap the map to move the pin to your socket or parking spot.';
  static const pinHintNoLocation = 'We couldn’t get your location. Tap the map to drop the pin where your place is.';
  static const chargingPriceLabel = 'Charging price per hour (₹)';
  static const parkingPriceLabel = 'Parking price per hour (₹)';
  static const chargingLimit = 'Charging must be between ₹20 and ₹120 per hour.';
  static const parkingLimit = 'Parking must be between ₹10 and ₹80 per hour.';
  static const suggestPrice = 'Suggest a price';
  static const socketLabel = 'Socket';
  static const socket15 = '15A household socket';
  static const socket16 = '16A heavy duty';
  static const takePhoto = 'Take a photo';
  static const retakePhoto = 'Retake photo';
  static const photoHint = 'A clear photo of your socket or parking bay helps drivers trust the listing.';
  static const photoNeeded = 'We need a photo of your socket or parking bay to continue.';
  static const photoTooBig = 'That photo is too large. Please take it again.';
  static const uploadingPhoto = 'Uploading photo…';
  static const upiLabel = 'Your UPI ID';
  static const upiHint = 'Drivers pay you directly to this UPI ID.';
  static const upiError = 'Enter a UPI ID like name@bank.';
  static const phoneLabel = 'Phone number (optional)';
  static const phoneError = 'Enter a 10-digit phone number.';
  static const attestSocket = 'I have a heavy-duty 15A/16A socket with proper grounding/earthing.';
  static const attestMcb = 'My socket is connected to a dedicated MCB fuse breaker.';
  static const attestParking = 'I have a safe outdoor or porch area for parking.';
  static const attestConnection = 'My electricity connection allows me to charge other people’s vehicles.';
  static const listMyPlace = 'List my place';
  static const onboardSpoken =
      'Type the name of your place and drop the pin where it is. Choose what you offer and set your prices. '
      'Take a photo, enter your UPI ID so drivers can pay you, and tick the safety boxes. Then tap $listMyPlace.';

  // Explore
  static const filterBoth = 'Both';
  static const filterCharging = 'Charging';
  static const filterParking = 'Parking';
  static const showMap = 'Show map';
  static const showList = 'Show list';
  static const retry = 'Try again';
  static const emptyStations = 'No stations found nearby.';
  static String placesFound(int n) => n == 1 ? '1 place found.' : '$n places found.';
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
