import { ContactAdminButton } from "@/components/dm/ContactAdminButton";
import { InfoList, InfoPage, InfoSection } from "@/components/info/InfoPage";
import { BRAND_NAME, MY_SPACE } from "@/lib/brand";

export function AboutContent() {
  return (
    <InfoPage
      current="/about"
      title="Good books, a few minutes at a time"
      lead={`${BRAND_NAME} is for people who love books and never have enough time for them. Read the gist of one, keep the lines you like, and find the next book worth a whole weekend.`}
    >
      <InfoSection title="What you can do here">
        <InfoList
          items={[
            {
              name: "Gists",
              text: "Short reads that give you the heart of a book. Turn the pages sideways and swipe up for the next one. The more you read and save, the better they fit you.",
            },
            {
              name: "Explore",
              text: "Search the library or browse the New York Times bestsellers. Once you've signed in, you can also describe a mood and get books to match it.",
            },
            {
              name: MY_SPACE,
              text: "Your shelves: what you're reading, what you've finished, what you want next, and your favourites on top.",
            },
            {
              name: "Memories",
              text: "Lines and thoughts you keep while you read. Other readers never see them.",
            },
            {
              name: "Friends",
              text: "Add friends, see their shelves, and talk about books one to one or in a group.",
            },
            {
              name: "Reading mood",
              text: "Rainy nook, beach, midnight lamp. Pick one and the whole place takes on its light.",
            },
          ]}
        />
      </InfoSection>

      <InfoSection title="How gists are made">
        <p>
          Gists are written with the help of AI. We want them to be clear, honest and
          worth your time, but they can get a detail wrong.
        </p>
        <p>
          A gist is a way into a book, not a replacement for it. If one stays with you,
          read the book.
        </p>
      </InfoSection>

      <InfoSection id="contact" title="Talk to us">
        <p>
          A question, an idea, or something that isn&apos;t working? Send us a message. You
          don&apos;t need to add us as a friend first.
        </p>
        <div className="mt-4 font-sans">
          <ContactAdminButton />
        </div>
      </InfoSection>
    </InfoPage>
  );
}
