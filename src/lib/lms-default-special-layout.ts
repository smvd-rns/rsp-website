export interface CourseLayoutSeed {
  title?: string | null;
  short_description?: string | null;
  description?: string | null;
  thumbnail_url?: string | null;
}

const DEFAULT_INSTRUCTOR_AVATAR =
  "https://lh3.googleusercontent.com/d/1-J7UTjmtHcWbWS0yGBPdTb8K9XD2icSU=s1600";

const DEFAULT_HERO_SLIDES = [
  "https://lh3.googleusercontent.com/d/1Bpk-lc_U4E2Gxo8_9b-43X-fHbrYWwrU",
  "https://lh3.googleusercontent.com/d/1MN4z91XjyCUFfuOPKDCeBse8TwAfJRVg",
  "https://lh3.googleusercontent.com/d/1O3fWg2DJQe9OjftyazsN51GsieQlFHTI",
  "https://lh3.googleusercontent.com/d/11w6VyjYDU2nnpu2dCZxmEI1J6CIknPd2",
  "https://lh3.googleusercontent.com/d/1TyVI1qZG_H-_sV4AMjx4s0KMK9uL9OZ9",
  "https://lh3.googleusercontent.com/d/1vLIoTs884mJS5e_X0TElAwSFqtCFPzxt",
  "https://lh3.googleusercontent.com/d/1Rf589EQudojyzXvW-VoslX9-85tlcZYY",
  "https://lh3.googleusercontent.com/d/1xiif-If20kRnW9Y_uLyu97L9dNLAOi1d",
  "https://lh3.googleusercontent.com/d/1bMzO5xj3RjhY-yzWvblG1TIHSklYEjsw",
  "https://lh3.googleusercontent.com/d/1bj0d9uI_GxIiOxnWDZ8NGRkqxd8J-Jrt",
  "https://lh3.googleusercontent.com/d/10mK9cOKdMWbFdY6-54eMf8k8NttVQvqT",
  "https://lh3.googleusercontent.com/d/1V2dkDXRKYxUnhr6svJku7bFeqsvDEgzE",
  "https://lh3.googleusercontent.com/d/1EiBnGGZEEbhHbEAtKrkWaxVj2rjssowf",
  "https://lh3.googleusercontent.com/d/1gh3Xk7FzDUldPCd99ZtrE9PH6H93guN_",
  "https://lh3.googleusercontent.com/d/1CXURMsM6guqQh9zT_RxeNOJGZbGBrI-3",
];

const DEFAULT_FEATURE_ITEMS = [
  {
    icon: "🧘",
    title: "Daily Mindfulness Practices",
    text: "Simple yet powerful techniques you can implement immediately in your daily routine.",
  },
  {
    icon: "📖",
    title: "Timeless Vedic Philosophy",
    text: "Deep dive into the Bhagavad Gita, Upanishads, and other sacred texts.",
  },
  {
    icon: "🌱",
    title: "Practical Life Application",
    text: "Bridge ancient wisdom to your career, relationships, and personal growth.",
  },
  {
    icon: "🧠",
    title: "Mental Clarity & Focus",
    text: "Learn yogic techniques to sharpen concentration and reduce stress.",
  },
  {
    icon: "💫",
    title: "Spiritual Development",
    text: "Cultivate a deeper sense of purpose, meaning, and inner peace.",
  },
  {
    icon: "🎓",
    title: "Expert Guidance",
    text: "Learn directly from a renowned Vedic scholar with 30+ years of experience.",
  },
];

const DEFAULT_BOOKS = [
  {
    id: 1,
    title: "The Happiness Paradox (SS Series - Book 1)",
    price: "₹170.00",
    url: "https://voicepublication.in/products/the-happiness-paradox",
    image:
      "https://cdn.shopify.com/s/files/1/0614/8639/9543/files/TheHappinessParadox-cover.jpg?v=1780304890",
  },
  {
    id: 3,
    title: "Decoding the Self (CC Series - Book 1)",
    price: "₹200.00",
    url: "https://voicepublication.in/products/decoding-the-self",
    image:
      "https://cdn.shopify.com/s/files/1/0614/8639/9543/files/TCCDecodingtheself-cover.jpg?v=1780305591",
  },
  {
    id: 5,
    title: "Your Best Friend",
    price: "₹280.00",
    url: "https://voicepublication.in/products/your-best-friend",
    image:
      "https://cdn.shopify.com/s/files/1/0614/8639/9543/files/YourBestFriend-front.jpg?v=1764746523",
  },
  {
    id: 6,
    title: "Wisdom Eye (Course 1) - Laying the Foundation for Success",
    price: "₹150.00",
    url: "https://voicepublication.in/products/wisdom-eye",
    image:
      "https://cdn.shopify.com/s/files/1/0614/8639/9543/files/WisdomEye-cover.jpg?v=1780304483",
  },
];

/**
 * Builds the standard 9-section Special Course layout for a course,
 * seeding the hero banner with the course's title, description, and thumbnail.
 */
export const buildDefaultSpecialLayout = (
  course?: CourseLayoutSeed | null,
) => ({
  blocks: [
    {
      id: "def-hero",
      type: "hero",
      props: {
        title: course?.title || "Transform Your Life with Vedic Wisdom",
        subtitle:
          course?.short_description ||
          "Join thousands of students on a journey of self-discovery and spiritual growth.",
        badge: "🌟 Featured Course",
        background: "#1A1B4B",
        backgroundImage: "",
        overlayOpacity: 0.5,
        textColor: "#ffffff",
        subtitleColor: "rgba(255,255,255,0.8)",
        align: "left",
        titleSize: 48,
        subtitleSize: 18,
        ctaText: "Enroll Now",
        ctaColor: "linear-gradient(135deg, #FF9F1C, #E07A5F)",
        ctaTextColor: "#fff",
        secondaryCta: "",
        showStats: true,
        studentsCount: "",
        rating: "",
        duration: "Self-paced",
        paddingY: 80,
        layoutMode: "split",
        rightAssetType: "image",
        rightImage: course?.thumbnail_url || "",
        rightVideoUrl: "",
        rightImageHeight: 400,
        rightImageFit: "contain",
      },
    },
    {
      id: "def-text",
      type: "text",
      props: {
        eyebrow: "About This Course",
        heading: "What You Will Discover",
        content:
          course?.description ||
          "This course takes you on a profound journey through ancient Vedic philosophy, making timeless wisdom accessible and applicable to modern life.",
        background: "#ffffff",
        headingColor: "#1A1B4B",
        textColor: "#4B5563",
        align: "left",
        maxWidth: 800,
        paddingY: 60,
      },
    },
    {
      id: "def-features",
      type: "features",
      props: {
        eyebrow: "What You Will Learn",
        heading: "Course Highlights",
        subheading:
          "Everything you need to transform your life with Vedic knowledge",
        background: "#F8F9FE",
        headingColor: "#1A1B4B",
        accentColor: "#FF9F1C",
        columns: 3,
        iconPosition: "top",
        paddingY: 60,
        items: DEFAULT_FEATURE_ITEMS,
      },
    },
    {
      id: "def-instructor",
      type: "instructor",
      props: {
        heading: "Meet Your Instructor",
        name: "Radheshyam Das",
        title: "Founding Director, VOICE & Renowned Vedic Educator",
        bio: "Radheshyam Das holds a Master's degree from IIT Bombay and is a celebrated author, speaker, and spiritual mentor. Having dedicated over three decades to studying and teaching Vedic literature, he has inspired tens of thousands of youths and professionals across the globe.",
        avatar: DEFAULT_INSTRUCTOR_AVATAR,
        credentials: [
          "IIT Bombay Alumni",
          "30+ Years Teaching",
          "Author & Speaker",
          "VOICE Director",
        ],
        background: "#fff",
        cardBackground: "#F8F9FE",
        paddingY: 60,
      },
    },
    {
      id: "def-hero-slides",
      type: "system_hero_slides",
      props: {
        autoplayInterval: 5000,
        heroSlides: DEFAULT_HERO_SLIDES,
      },
    },
    {
      id: "def-cta",
      type: "cta",
      props: {
        heading: "Ready to Transform Your Life?",
        subheading:
          "Join thousands of students who have already started their journey.",
        ctaText: "Enroll Now — Start Learning Today",
        background: "linear-gradient(135deg, #1A1B4B, #2D1B69)",
        btnColor: "#FF9F1C",
        btnTextColor: "#1A1B4B",
        paddingY: 70,
      },
    },
    {
      id: "def-enroll",
      type: "enroll_card",
      props: {
        headerBg: "linear-gradient(135deg, #1A1B4B, #2D1B69)",
        headerTitle: "Start Your Journey Today",
        headerSubtitle: "Join thousands of students transforming their lives",
        background: "#F0F2F5",
        btnColor: "linear-gradient(135deg, #FF9F1C, #E07A5F)",
        btnText: "Enroll Now",
        paddingY: 60,
        guarantees: [
          "Lifetime access",
          "Learn at your own pace",
          "Certificate on completion",
        ],
      },
    },
    {
      id: "def-books",
      type: "system_books",
      props: {
        heading: "Featured Books",
        subLabel: "Publications",
        viewAllUrl: "https://voicepublication.in",
        books: DEFAULT_BOOKS,
      },
    },
    {
      id: "def-reviews",
      type: "course_reviews",
      props: {
        background: "#ffffff",
        paddingY: 48,
      },
    },
  ],
});
