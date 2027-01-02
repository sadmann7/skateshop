import type { CSSProperties } from "react";

import {
  Body,
  Button,
  Column,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Img,
  Link,
  Preview,
  Row,
  Section,
  Text,
} from "react-email";

import { VariantName } from "@/components/variant-name";
import {
  type OrderEmailContent,
  splitIsolates,
} from "@/lib/order-email-content";

const colors = {
  page: "#F4F4F5",
  card: "#FFFFFF",
  text: "#0A0A0A",
  muted: "#71717A",
  footer: "#52525B",
  border: "#E4E4E7",
  subtle: "#FAFAFA",
};

const fontFamily =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans Arabic", "Geeza Pro", sans-serif';

export function OrderEmail({ content }: { content: OrderEmailContent }) {
  const isRtl = content.direction === "rtl";
  const start = isRtl ? "right" : "left";
  const end = isRtl ? "left" : "right";
  const text: CSSProperties = { textAlign: start, color: colors.text };
  const muted: CSSProperties = { ...text, color: colors.muted };

  return (
    <Html lang={content.locale} dir={content.direction}>
      <Head>
        <meta name="color-scheme" content="light only" />
        <meta name="supported-color-schemes" content="light only" />
        <style>
          {":root{color-scheme:light only;supported-color-schemes:light only;}"}
        </style>
      </Head>
      <Preview>{content.preview}</Preview>
      <Body
        dir={content.direction}
        lang={content.locale}
        style={{
          margin: 0,
          padding: "32px 12px",
          backgroundColor: colors.page,
          fontFamily,
          direction: content.direction,
        }}
      >
        <Container
          style={{
            maxWidth: 560,
            backgroundColor: colors.card,
            borderRadius: 12,
            border: `1px solid ${colors.border}`,
            overflow: "hidden",
          }}
        >
          <Section
            style={{
              backgroundColor: content.brand.accent,
              padding: "20px 28px",
            }}
          >
            <Row>
              <Column style={{ width: 40, verticalAlign: "middle" }}>
                {content.brand.logoUrl ? (
                  <Img
                    src={content.brand.logoUrl}
                    alt=""
                    width={36}
                    height={36}
                    style={{
                      borderRadius: 8,
                      backgroundColor: colors.card,
                      objectFit: "cover",
                    }}
                  />
                ) : (
                  <Text
                    style={{
                      margin: 0,
                      width: 36,
                      height: 36,
                      lineHeight: "36px",
                      borderRadius: 8,
                      textAlign: "center",
                      fontSize: 18,
                      fontWeight: 700,
                      color: content.brand.accent,
                      backgroundColor: content.brand.accentForeground,
                    }}
                  >
                    {content.brand.initial}
                  </Text>
                )}
              </Column>
              <Column
                style={{
                  verticalAlign: "middle",
                  [isRtl ? "paddingRight" : "paddingLeft"]: 12,
                }}
              >
                <Text
                  style={{
                    margin: 0,
                    fontSize: 17,
                    fontWeight: 600,
                    textAlign: start,
                    color: content.brand.accentForeground,
                  }}
                >
                  {content.brand.name}
                </Text>
              </Column>
            </Row>
          </Section>

          <Section style={{ padding: "32px 28px 8px" }}>
            <Text
              style={{
                ...muted,
                margin: "0 0 8px",
                fontSize: 13,
                letterSpacing: "0.02em",
              }}
            >
              <IsolatedText text={content.orderLabel} />
            </Text>
            <Heading
              as="h1"
              style={{
                ...text,
                margin: "0 0 12px",
                fontSize: 24,
                lineHeight: "30px",
                fontWeight: 600,
              }}
            >
              <IsolatedText text={content.heading} />
            </Heading>
            <Text
              style={{ ...muted, margin: 0, fontSize: 15, lineHeight: "23px" }}
            >
              <IsolatedText text={content.intro} />
            </Text>
            {content.tracking ? (
              <Section
                style={{
                  marginTop: 20,
                  padding: "12px 16px",
                  borderRadius: 8,
                  backgroundColor: colors.subtle,
                  border: `1px solid ${colors.border}`,
                }}
              >
                <Text style={{ ...muted, margin: 0, fontSize: 12 }}>
                  {content.tracking.label}
                </Text>
                <Text
                  style={{
                    ...text,
                    margin: "2px 0 0",
                    fontSize: 15,
                    fontWeight: 600,
                    fontFamily:
                      "ui-monospace, SFMono-Regular, Menlo, monospace",
                  }}
                >
                  <span dir="ltr">{content.tracking.value}</span>
                </Text>
              </Section>
            ) : null}
          </Section>

          <Section style={{ padding: "16px 28px 0" }}>
            <Text
              style={{
                ...text,
                margin: "0 0 4px",
                fontSize: 14,
                fontWeight: 600,
              }}
            >
              {content.itemsLabel}
            </Text>
            {content.items.map((item, index) => (
              <Row
                key={index}
                style={{ borderTop: `1px solid ${colors.border}` }}
              >
                {item.imageUrl ? (
                  <Column style={{ width: 60, padding: "12px 0" }}>
                    <Img
                      src={item.imageUrl}
                      alt=""
                      width={48}
                      height={48}
                      style={{ borderRadius: 6, objectFit: "cover" }}
                    />
                  </Column>
                ) : null}
                <Column style={{ padding: "12px 0", verticalAlign: "middle" }}>
                  <Text style={{ ...text, margin: 0, fontSize: 14 }}>
                    {item.name}
                  </Text>
                  <Text style={{ ...muted, margin: "2px 0 0", fontSize: 13 }}>
                    {item.variant ? (
                      <>
                        {/* The plain-text part drops markup, so it needs isolate characters. */}
                        {isRtl ? "\u2068" : null}
                        <VariantName name={item.variant} />
                        {isRtl ? "\u2069" : null} ·{" "}
                      </>
                    ) : null}
                    {item.quantity}
                  </Text>
                </Column>
                <Column
                  style={{
                    padding: "12px 0",
                    verticalAlign: "middle",
                    textAlign: end,
                    whiteSpace: "nowrap",
                  }}
                >
                  <Text
                    style={{ ...text, margin: 0, fontSize: 14, textAlign: end }}
                  >
                    <span dir="ltr">{item.price}</span>
                  </Text>
                </Column>
              </Row>
            ))}
            <Hr style={{ margin: 0, borderColor: colors.border }} />
            {content.totals.map((line) => (
              <Row key={line.label}>
                <Column style={{ paddingTop: 10 }}>
                  <Text
                    style={{
                      ...(line.isStrong ? text : muted),
                      margin: 0,
                      fontSize: 14,
                      fontWeight: line.isStrong ? 600 : 400,
                    }}
                  >
                    <IsolatedText text={line.label} />
                  </Text>
                </Column>
                <Column style={{ paddingTop: 10, textAlign: end }}>
                  <Text
                    style={{
                      ...(line.isStrong ? text : muted),
                      margin: 0,
                      fontSize: 14,
                      fontWeight: line.isStrong ? 600 : 400,
                      textAlign: end,
                    }}
                  >
                    <span dir="ltr">{line.value}</span>
                  </Text>
                </Column>
              </Row>
            ))}
          </Section>

          {content.shipTo ? (
            <Section style={{ padding: "24px 28px 0" }}>
              <Text
                style={{
                  ...text,
                  margin: "0 0 4px",
                  fontSize: 14,
                  fontWeight: 600,
                }}
              >
                {content.shipTo.label}
              </Text>
              <Text
                style={{
                  ...muted,
                  margin: 0,
                  fontSize: 14,
                  lineHeight: "21px",
                }}
              >
                {content.shipTo.lines.map((line, index) => (
                  <span key={index}>
                    {index > 0 ? <br /> : null}
                    {line}
                  </span>
                ))}
              </Text>
            </Section>
          ) : null}

          <Section style={{ padding: "28px 28px 32px", textAlign: start }}>
            <Button
              href={content.action.href}
              style={{
                display: "inline-block",
                padding: "12px 20px",
                borderRadius: 8,
                fontSize: 14,
                fontWeight: 600,
                textDecoration: "none",
                backgroundColor: content.brand.accent,
                color: content.brand.accentForeground,
              }}
            >
              <IsolatedText text={content.action.label} />
            </Button>
            {content.review ? (
              <Text
                style={{
                  ...muted,
                  margin: "20px 0 0",
                  fontSize: 14,
                  lineHeight: "21px",
                }}
              >
                <IsolatedText text={content.review.prompt} />{" "}
                <Link
                  href={content.review.href}
                  style={{ color: colors.text, textDecoration: "underline" }}
                >
                  <IsolatedText text={content.review.label} />
                </Link>
              </Text>
            ) : null}
          </Section>
        </Container>
        <Text
          style={{
            margin: "16px auto 0",
            maxWidth: 560,
            fontSize: 12,
            lineHeight: "18px",
            textAlign: "center",
            color: colors.footer,
          }}
        >
          <IsolatedText text={content.footer} />
        </Text>
      </Body>
    </Html>
  );
}

function IsolatedText({ text }: { text: string }) {
  return splitIsolates(text).map((part, index) =>
    part.isIsolated ? (
      <span key={index} style={{ whiteSpace: "nowrap" }}>
        {`\u2068${part.value}\u2069`}
      </span>
    ) : (
      part.value
    ),
  );
}
