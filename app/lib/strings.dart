/// Every user-visible string lives here so a translation can replace this one file later.
class Strings {
  static const appName = 'VoltShare';

  // Sign-in
  static const signInTagline = 'Find and share EV charging and parking.';
  static const signInWithGoogle = 'Continue with Google';
  static const signInSpoken = 'Welcome to $appName. $signInTagline Tap $signInWithGoogle to start.';
  static const continueAsDev = 'Continue as developer';

  static const listen = 'Listen';
  static const stopListening = 'Stop';

  // Navigation
  static const tabExplore = 'Explore';
  static const exploreTitle = 'Charge & park nearby';
  static const tabBookings = 'Bookings';
  static const tabDrive = 'Range';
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
      'VoltShare connects people who need EV charging or parking with people who offer it. VoltShare is an intermediary: the host provides the socket or the space, the driver uses it, and VoltShare is not a party to that arrangement.\n\n'
      'Hosts are responsible for their premises, for the electrical safety of their socket, and for having the right to let the space and to allow charging from their electricity connection.\n\n'
      'Drivers pay hosts directly by UPI. VoltShare does not handle the money and cannot refund it.\n\n'
      '(These terms are a draft and must be written and reviewed by a lawyer before launch.)';
  static const privacyBody = '$legalPlaceholder\n\n'
      'VoltShare collects your Google account name and email, your location while you use the app, photos you upload of your socket or parking space, your vehicle registration number, your UPI ID and phone number if you give them, and your bookings and reports.\n\n'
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
  static const statusOpen = 'Available';
  static const statusClosed = 'Not available';
  static const pricesTitle = 'Prices';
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
  static const errOffline = 'Can’t reach VoltShare. Check your connection and try again.';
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

  // Contact the host
  static const callHost = 'Call host';
  static const whatsAppHost = 'WhatsApp';
  static String couldNotOpen(String phone) => 'Couldn’t open the app. The host’s number is $phone';
  static const questionsContactHost = 'Questions? Contact the host';
  static String whatsAppAboutBooking(String place) => 'Hi, I have an VoltShare booking at $place.';
  static String whatsAppSocketDown(String place) => 'Hi, I’m at $place for my VoltShare booking and the socket is not working. Can you help?';

  // Payment
  static const payTitle = 'Pay the host directly';
  static String payWithUpi(String amount) => 'Pay $amount with UPI';
  static const payStep1 = 'Pay in your UPI app (GPay, PhonePe, Paytm, BHIM)';
  static const payStep2 = 'Come back and tap “I’ve paid”';
  static const payStep3 = 'The host confirms they received it';
  static const iHavePaid = 'I’ve paid';
  static const waitingForHost = 'You said you paid. Waiting for the host to confirm.';
  static const viewPayment = 'Payment';
  static const unpaid = 'Not paid yet';
  static const driverSaysPaid = 'The driver says they paid. Check your UPI app, then tap Received.';

  // Charging session
  static const chargingTitle = 'Charging';
  static const openCharging = 'Charging timer';
  static const timeLeft = 'left';
  static const startsIn = 'until start';
  static const timeUp = 'Time’s up, please unplug';
  static const energyAdded = 'energy added';
  static const batteryAdded = 'battery';
  static const rangeAdded = 'range';
  static const setEvForEstimate = 'Choose your EV on the Range tab to see the energy added.';
  static const socketNotWorking = 'Socket not working?';
  static const socketHelp = 'Call or WhatsApp the host. If they can’t fix it, report the place so others know.';
  static const noHostPhone = 'The host has not added a phone number.';
  static const stopTimer = 'Stop timer';

  // Navigation
  static const navigate = 'Navigate';
  static String navigatingTo(String place) => 'Navigating to $place';
  static const navNoLocation = 'Turn on location to navigate.';
  static const navNoRoute = 'Couldn’t find a route. Check your internet.';
  static const findingRoute = 'Finding route…';
  static const rerouting = 'Rerouting';
  static const arrived = 'You have arrived';
  static String inDistance(String d) => 'In $d';
  static const recenter = 'Re-centre';
  static const mute = 'Mute voice';
  static const unmute = 'Unmute voice';
  static const endNav = 'End';
  static String arriveWith(int soc) => 'You’ll arrive with about $soc% battery';
  static const notEnoughCharge = 'Not enough charge to get there';

  // Range learner
  static const driveTitle = 'Your real range';
  static const yourEv = 'Your EV';
  static const driveLoadFailed = 'We couldn’t load the EV list.';
  static const realRange = 'Real range right now';
  static String rangeBand(int low, int high) => 'Plan for $low km · up to $high km';
  static String vsRated(int km) => 'Your dashboard-style estimate would say $km km';
  static const basisRated = 'Based on the maker’s figure. Log a drive to make it yours.';
  static const basisThisDrive = 'Based mostly on this drive';
  static String basisYourDrives(int n) => 'Based on your $n drive${n == 1 ? '' : 's'}';
  static String basisCrowd(int n) => 'Based on $n drives by VoltShare users with this EV';
  static const batteryNow = 'Battery now';
  static const updateSocHint = 'Tap − each time your dashboard drops a percent.';
  static const kmDriven = 'km driven';
  static const batteryUsed = 'battery used';
  static const kmPerPercent = 'km per 1%';
  static const startDrive = 'Start a drive';
  static const endDrive = 'End drive';
  static const driveHowTo = 'Set your battery %, start a drive, and lower the % as your dashboard drops. GPS measures the distance.';
  static const loggingDrive = 'Measuring your drive for the range estimate';
  static const driveTooShort = 'Too short to learn from: drive at least 2 km and use at least 2%.';
  static String driveSaved(String km, int used) => 'Saved: $km km on $used%.';
  static const recentDrives = 'Recent drives';
  static String fullChargeKm(int km) => '$km km on a full charge';
  static const shareTitle = 'Help other EV drivers?';
  static const shareBody =
      'Share this drive’s distance, battery used and mode, with no location or name, so drivers with the same EV get a realistic range.';
  static const shareYes = 'Share';
  static const shareNo = 'Not now';
}
