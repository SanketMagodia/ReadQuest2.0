import { InfoLink } from "@/components/info/InfoLink";
import { InfoList, InfoPage, InfoSection } from "@/components/info/InfoPage";
import { BRAND_NAME } from "@/lib/brand";

/** Change this whenever the words below change. */
const UPDATED = "30 December 2026";

/**
 * Every line here describes what the code does today. If you add a feature
 * that stores or sends something new, it belongs on this page too.
 */
export function PrivacyContent() {
  return (
    <InfoPage
      current="/privacy"
      title="Your privacy"
      lead={`What ${BRAND_NAME} keeps, who can see it, and where it goes. Last updated ${UPDATED}.`}
    >
      <InfoSection title="The short version">
        <ul>
          <li>Your profile and shelves are public. Your memories and chats are not.</li>
          <li>We use what you read to choose your next gists.</li>
          <li>We don&apos;t sell your personal information.</li>
        </ul>
      </InfoSection>

      <InfoSection title="What we keep">
        <InfoList
          items={[
            {
              name: "Your account",
              text: "Username, name, photo, bio and reading mood, and your email if you give us one. Passwords are stored scrambled, so we can't read them. If you use Google to sign in, Google gives us your name, email and photo.",
            },
            {
              name: "Your reading",
              text: "The books on your shelves, the books you follow, and which gists you were shown, read, saved or skipped.",
            },
            {
              name: "Your memories",
              text: "The lines and notes you keep.",
            },
            {
              name: "Your own gists",
              text: "Gists you ask for in your own words, and what you asked.",
            },
            {
              name: "Your people",
              text: "Friends, friend requests, who you follow, and the messages you send.",
            },
          ]}
        />
      </InfoSection>

      <InfoSection title="Who can see it">
        <InfoList
          items={[
            {
              name: "Everyone",
              text: "Your username, name, photo, bio, mood, shelves, followers, who you follow and when you joined. People can see these without an account.",
            },
            {
              name: "People in a chat",
              text: "The messages in it. Someone added to a group later can read what was said before.",
            },
            {
              name: "Only you",
              text: "Your memories, your own gists and your gist history. No other reader can see them.",
            },
            {
              name: "Our team",
              text: "Your email and account details. Chats and memories are stored on our servers and aren't end-to-end encrypted, so please don't put passwords or bank details in them.",
            },
          ]}
        />
      </InfoSection>

      <InfoSection title="Where it goes">
        <InfoList
          items={[
            {
              name: "AI service",
              text: "We use OpenRouter to choose and write gists. It gets the titles, authors and genres of books you've liked or skipped, the mood you describe in Explore, and what you ask for in your own gists. We don't send your name, email, messages or memories.",
            },
            {
              name: "Google Analytics",
              text: "Shows us how the site is used. It gets the pages you open, what you search for or describe in Explore, what you do with books and friends, and an ID for your account. It doesn't get your name, email, messages or memories.",
            },
            {
              name: "Open Library",
              text: "Finds books and covers. It gets the words you search for in Explore, but not who searched.",
            },
            {
              name: "Hosting",
              text: "The companies that run our servers and database hold this information for us.",
            },
          ]}
        />
      </InfoSection>

      <InfoSection title="Cookies">
        <p>
          One cookie keeps you signed in for up to 30 days. Google Analytics sets its own.
          Your browser also remembers small choices, such as your mood and whether the
          sidebar is open.
        </p>
      </InfoSection>

      <InfoSection title="What you can do">
        <ul>
          <li>Change your name, photo, bio and mood in My space.</li>
          <li>Remove books from your shelves, and edit or delete your memories.</li>
          <li>Reset your gist history from My space.</li>
          <li>
            Delete your account by <InfoLink href="/about#contact">messaging us</InfoLink>. We
            remove your profile, shelves, memories and messages. Books and shared gists you
            added to the library stay, without your name.
          </li>
        </ul>
      </InfoSection>
    </InfoPage>
  );
}
