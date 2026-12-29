import { InfoLink } from "@/components/info/InfoLink";
import { InfoPage, InfoSection } from "@/components/info/InfoPage";
import { BRAND_NAME } from "@/lib/brand";

export function GuidelinesContent() {
  return (
    <InfoPage
      current="/guidelines"
      title="Be good company"
      lead={`Most of ${BRAND_NAME} is just you and a book. These few rules are for the parts you share: your profile, your chats and your groups.`}
    >
      <InfoSection title="In chats and groups">
        <ul>
          <li>Be kind. Argue about the book, not the person.</li>
          <li>Warn people before you give away an ending.</li>
          <li>No harassment, hate, threats or unwanted sexual messages.</li>
          <li>Only add people to a group if they&apos;d be glad to be there.</li>
        </ul>
      </InfoSection>

      <InfoSection title="On your profile">
        <ul>
          <li>Be yourself. Don&apos;t pretend to be another reader, an author or a publisher.</li>
          <li>Anyone can see your name, photo and bio, so keep them fit for everyone.</li>
        </ul>
      </InfoSection>

      <InfoSection title="Fair play">
        <ul>
          <li>No spam, scams or selling.</li>
          <li>Don&apos;t share pirated books, or links to them.</li>
          <li>Don&apos;t use bots, or copy the site&apos;s content in bulk.</li>
        </ul>
      </InfoSection>

      <InfoSection title="Looking after yourself">
        <p>
          Keep passwords, addresses and other private details out of chats. You can leave a
          group or remove a friend at any time, and you don&apos;t have to explain why.
        </p>
      </InfoSection>

      <InfoSection title="If something goes wrong">
        <p>
          <InfoLink href="/about#contact">Message us</InfoLink> with the person&apos;s username
          and what happened. If someone is in danger, contact your local emergency services
          first.
        </p>
        <p>
          When someone breaks these rules, we may delete their account and everything in it.
        </p>
      </InfoSection>
    </InfoPage>
  );
}
