import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Section,
  Text,
} from "react-email";

import type { StoreInviteEmailContent } from "@/lib/store-invites";

const colors = {
  page: "#F4F4F5",
  card: "#FFFFFF",
  text: "#0A0A0A",
  muted: "#71717A",
  border: "#E4E4E7",
};

const fontFamily =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

export function StoreInviteEmail({
  content,
}: {
  content: StoreInviteEmailContent;
}) {
  return (
    <Html lang="en" dir="ltr">
      <Head>
        <meta name="color-scheme" content="light only" />
        <meta name="supported-color-schemes" content="light only" />
      </Head>
      <Preview>{content.preview}</Preview>
      <Body
        style={{
          margin: 0,
          padding: "32px 12px",
          backgroundColor: colors.page,
          fontFamily,
        }}
      >
        <Container
          style={{
            maxWidth: 560,
            backgroundColor: colors.card,
            borderRadius: 12,
            border: `1px solid ${colors.border}`,
            padding: "32px 28px",
          }}
        >
          <Heading
            as="h1"
            style={{
              margin: "0 0 12px",
              fontSize: 22,
              lineHeight: "28px",
              fontWeight: 600,
              color: colors.text,
            }}
          >
            {content.heading}
          </Heading>
          <Text
            style={{
              margin: "0 0 24px",
              fontSize: 15,
              lineHeight: "22px",
              color: colors.text,
            }}
          >
            {content.body}
          </Text>
          <Section style={{ margin: "0 0 24px" }}>
            <Button
              href={content.url}
              style={{
                display: "inline-block",
                padding: "10px 18px",
                borderRadius: 8,
                backgroundColor: colors.text,
                color: colors.card,
                fontSize: 14,
                fontWeight: 600,
                textDecoration: "none",
              }}
            >
              {content.action}
            </Button>
          </Section>
          <Text
            style={{
              margin: 0,
              fontSize: 13,
              lineHeight: "20px",
              color: colors.muted,
            }}
          >
            {content.footer}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}
