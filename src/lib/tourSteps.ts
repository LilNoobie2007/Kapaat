/**
 * Interactive cross-tab Atelier Tour definitions and localized labels.
 * Each step specifies the target tab, optional Closet sub-mode, and DOM anchor.
 */
import type { TabId } from '../types/navigation';
import type { ToneId } from '../types/profile';

/** One step of the guided cross-tab tour. */
export interface TourStep {
  /** Stable identifier. */
  id: string;
  /** Tab the tour automatically navigates to for this step. */
  tab: TabId;
  /** Optional Closet sub-view to activate automatically. */
  closetMode?: 'lookbook' | 'insights';
  /** CSS selector of the live UI section to spotlight. */
  selector: string;
  /** Step title. */
  title: string;
  /** Short, clear feature explanation. */
  body: string;
}

/** UI button and prompt strings for the tour. */
export interface TourUiLabels {
  /** Prompt eyebrow. */
  inviteEyebrow: string;
  /** Prompt heading. */
  inviteTitle: string;
  /** Prompt body. */
  inviteBody: string;
  /** Start tour CTA. */
  start: string;
  /** Skip prompt CTA. */
  skip: string;
  /** Previous step button. */
  back: string;
  /** Next step button. */
  next: string;
  /** Final button on the last step. */
  finish: string;
}

/**
 * Returns localized prompt and button copy for the guided tour.
 *
 * @param tone - Member language tone.
 * @returns Tour UI strings.
 */
export function tourLabels(tone: ToneId): TourUiLabels {
  if (tone === 'mumbai_hinglish') {
    return {
      inviteEyebrow: 'Welcome to Kapaat',
      inviteTitle: 'Chota sa Atelier Tour karein?',
      inviteBody: 'Har tab mein ghum kar dikhayenge — Today, Closet, Insights, Studio, Trips aur Profile.',
      start: 'Tour shuru karo',
      skip: 'Baad mein',
      back: 'Peeche',
      next: 'Aage',
      finish: 'Done, chalo shuru karein',
    };
  }
  if (tone === 'clean_hindi') {
    return {
      inviteEyebrow: 'कपाट में स्वागत है',
      inviteTitle: 'क्या आप छोटा सा परिचय टूर देखना चाहेंगे?',
      inviteBody: 'हम आपको हर टैब — टुडे, क्लॉज़ेट, इनसाइट्स, स्टूडियो, ट्रिप्स और प्रोफ़ाइल — की झलक दिखाएंगे।',
      start: 'टूर शुरू करें',
      skip: 'अभी नहीं',
      back: 'पीछे',
      next: 'आगे',
      finish: 'शुरू करें',
    };
  }
  return {
    inviteEyebrow: 'Welcome inside',
    inviteTitle: 'Take a quick Atelier Tour?',
    inviteBody: 'We will walk you through each room — Today, Closet, Insights, Studio, Trips and Profile.',
    start: 'Start tour',
    skip: 'Skip for now',
    back: 'Back',
    next: 'Next',
    finish: 'Begin using Kapaat',
  };
}

/**
 * Returns the ordered cross-tab walkthrough steps in the member's language tone.
 *
 * @param tone - Member language tone.
 * @returns Eight guided steps spanning every tab in Kapaat.
 */
export function tourStepsFor(tone: ToneId): readonly TourStep[] {
  if (tone === 'mumbai_hinglish') {
    return [
      {
        id: 'today-weather',
        tab: 'today',
        selector: '[data-tour="today-weather"]',
        title: 'Today · Live Weather & Concierge',
        body: 'Yahan aapke sheher ka live mausam aur voice/text Concierge milta hai — English, Hinglish ya Hindi mein pucho kya pehenna hai.',
      },
      {
        id: 'today-bell',
        tab: 'today',
        selector: '[data-tour="notification-bell"]',
        title: 'Atelier Alerts & Swipe to Shuffle',
        body: 'Bell icon mein daily looks, baarish alerts aur laundry notes milenge. Look card par left/right swipe karke turant naya outfit dekho.',
      },
      {
        id: 'closet-lookbook',
        tab: 'closet',
        closetMode: 'lookbook',
        selector: '[data-tour="closet-modes"]',
        title: 'Closet · Lookbook & Laundry',
        body: 'Yahan aapke saare kapde clean lookbook mein milte hain. Color, fabric ya Clean/In wash se filter karo aur ek tap mein laundry mark karo.',
      },
      {
        id: 'closet-insights',
        tab: 'closet',
        closetMode: 'insights',
        selector: '[data-tour="closet-content"]',
        title: 'Closet · Wardrobe Insights',
        body: 'Insights mein aapka Color DNA aur ₹ Cost-Per-Wear dikhta hai, taaki pata chale kaunse kapde sabse zyada value de rahe hain.',
      },
      {
        id: 'studio',
        tab: 'studio',
        selector: '[data-tour="studio-picker"]',
        title: 'Studio · Private On-Device Cutouts',
        body: 'Ek saath kai photos select karo. Background removal seedha aapke phone par hota hai — fast, clean aur compressed.',
      },
      {
        id: 'trips',
        tab: 'trips',
        selector: '[data-tour="trips-planner"]',
        title: 'Trips · Pan-India Capsule Packer',
        body: 'Koi bhi city aur dates chuno — Kapaat wahan ka weather dekh kar minimal packing capsule aur checklist bana deta hai.',
      },
      {
        id: 'profile',
        tab: 'profile',
        selector: '[data-tour="profile-controls"]',
        title: 'Profile · Theme, Backup & Replay',
        body: 'Daylight ya Velvet theme badlo, wardrobe ka JSON backup save karo, aur jab chaaho yeh tour dobara dekh sakte ho.',
      },
      {
        id: 'dock',
        tab: 'today',
        selector: '[data-tour="bottom-dock"]',
        title: 'Swipe ya Tap — Bilkul Native Feel',
        body: 'Neeche dock par tap karo ya screen par left/right swipe karke aaraam se tabs badlo. Aapka atelier ready hai.',
      },
    ];
  }

  if (tone === 'clean_hindi') {
    return [
      {
        id: 'today-weather',
        tab: 'today',
        selector: '[data-tour="today-weather"]',
        title: 'टुडे · लाइव मौसम और कॉन्सीयर्ज',
        body: 'यहाँ लाइव मौसम के साथ हिंदी, हिंग्लिश या अंग्रेज़ी में बोलकर या लिखकर आउटफिट सुझाव ले सकते हैं।',
      },
      {
        id: 'today-bell',
        tab: 'today',
        selector: '[data-tour="notification-bell"]',
        title: 'अलर्ट्स और स्वाइप शफ़ल',
        body: 'घंटी आइकन में दैनिक सुझाव, बारिश और लॉन्ड्री सूचनाएं मिलेंगी। नए लुक के लिए आउटफिट कार्ड पर बाएं या दाएं स्वाइप करें।',
      },
      {
        id: 'closet-lookbook',
        tab: 'closet',
        closetMode: 'lookbook',
        selector: '[data-tour="closet-modes"]',
        title: 'क्लॉज़ेट · लुकबुक और लॉन्ड्री',
        body: 'यहाँ आपके सभी कपड़े सजे रहते हैं। रंग, कपड़े या धुलाई स्थिति के अनुसार फ़िल्टर करें और एक टैप में लॉन्ड्री बदलें।',
      },
      {
        id: 'closet-insights',
        tab: 'closet',
        closetMode: 'insights',
        selector: '[data-tour="closet-content"]',
        title: 'क्लॉज़ेट · वॉर्डरोब इनसाइट्स',
        body: 'इनसाइट्स में आपका कलर डीएनए और ₹ प्रति-उपयोग लागत दिखती है, जिससे बेहतर चुनाव करना आसान होता है।',
      },
      {
        id: 'studio',
        tab: 'studio',
        selector: '[data-tour="studio-picker"]',
        title: 'स्टूडियो · निजी ऑन-डिवाइस कटआउट',
        body: 'एक साथ कई तस्वीरें चुनें। बैकग्राउंड सीधे आपके फ़ोन पर हटता है और कम स्टोरेज में सेव होता है।',
      },
      {
        id: 'trips',
        tab: 'trips',
        selector: '[data-tour="trips-planner"]',
        title: 'ट्रिप्स · पैकिंग कैप्सूल प्लानर',
        body: 'कोई भी शहर और तारीख़ चुनें — कपाट वहाँ के मौसम के हिसाब से हल्का पैकिंग कैप्सूल और चेकलिस्ट बना देता है।',
      },
      {
        id: 'profile',
        tab: 'profile',
        selector: '[data-tour="profile-controls"]',
        title: 'प्रोफ़ाइल · थीम, बैकअप और टूर',
        body: 'डेलाइट या वेल्वेट थीम चुनें, वॉर्डरोब का बैकअप सेव करें, और कभी भी यह टूर दोबारा देखें।',
      },
      {
        id: 'dock',
        tab: 'today',
        selector: '[data-tour="bottom-dock"]',
        title: 'स्वाइप या टैप से सहज नेविगेशन',
        body: 'नीचे दिए डॉक पर टैप करें या स्क्रीन पर बाएं-दाएं स्वाइप करके टैब बदलें। आपका एटेलियर तैयार है।',
      },
    ];
  }

  return [
    {
      id: 'today-weather',
      tab: 'today',
      selector: '[data-tour="today-weather"]',
      title: 'Today · Live Weather & Concierge',
      body: 'Live sky conditions meet your multilingual concierge. Type or speak naturally in English, Hinglish, or Hindi to style for any plan.',
    },
    {
      id: 'today-bell',
      tab: 'today',
      selector: '[data-tour="notification-bell"]',
      title: 'Atelier Alerts & Swipe to Shuffle',
      body: 'Tap the bell anytime for look notes, rain alerts, and laundry reminders. Swipe left or right on your look card to shuffle outfits.',
    },
    {
      id: 'closet-lookbook',
      tab: 'closet',
      closetMode: 'lookbook',
      selector: '[data-tour="closet-modes"]',
      title: 'Closet · Lookbook & Laundry',
      body: 'Browse every garment in a clean masonry lookbook. Filter by colour, fabric, or wash status, and toggle laundry right from any card or sheet.',
    },
    {
      id: 'closet-insights',
      tab: 'closet',
      closetMode: 'insights',
      selector: '[data-tour="closet-content"]',
      title: 'Closet · Wardrobe Insights',
      body: 'Switch to Insights to explore your Color DNA and ₹ Cost-Per-Wear across everything you own.',
    },
    {
      id: 'studio',
      tab: 'studio',
      selector: '[data-tour="studio-picker"]',
      title: 'Studio · On-Device Vision Cutouts',
      body: 'Select multiple photos at once. Background removal and WebP compression run privately right on your device.',
    },
    {
      id: 'trips',
      tab: 'trips',
      selector: '[data-tour="trips-planner"]',
      title: 'Trips · Pan-India Capsule Packer',
      body: 'Pick any Indian city and travel dates to generate a weather-tuned capsule wardrobe and a persistent packing checklist.',
    },
    {
      id: 'profile',
      tab: 'profile',
      selector: '[data-tour="profile-controls"]',
      title: 'Profile · Theme, Backup & Replay',
      body: 'Switch between Daylight and Velvet Atelier themes, export a JSON backup, or replay this guided tour anytime.',
    },
    {
      id: 'dock',
      tab: 'today',
      selector: '[data-tour="bottom-dock"]',
      title: 'Swipe or Tap Anywhere',
      body: 'Use the bottom dock or swipe left and right across the screen to move effortlessly between rooms. Your atelier is ready.',
    },
  ];
}