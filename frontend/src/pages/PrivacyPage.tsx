import React from 'react';
import { Link } from 'react-router';

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="space-y-2">
    <h2 className="text-base font-extrabold text-gray-900">{title}</h2>
    <div className="space-y-2 text-sm text-gray-700 leading-relaxed">{children}</div>
  </section>
);

/** Public privacy policy (linked from Google's sign-in consent screen and the footer). */
export const PrivacyPage: React.FC = () => (
  <main className="flex-1 px-4 py-10">
    <article className="max-w-3xl mx-auto space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-black text-gray-900">Privacy Policy</h1>
        <p className="text-xs text-gray-500">Last updated: 4 December 2026</p>
        <p className="text-sm text-gray-700 leading-relaxed">
          This site is a <strong>portfolio demo</strong> of an online fashion store. It is not a real shop: no
          products are shipped and payments run in test mode, so no real money is ever charged. This page
          explains what the demo stores about you and why.
        </p>
      </header>

      <Section title="What we collect">
        <ul className="list-disc pl-5 space-y-1">
          <li>
            <strong>Account details:</strong> your name, email address and, if you set one, a password (stored
            only as a bcrypt hash, never in readable form).
          </li>
          <li>
            <strong>Sign in with Google:</strong> if you choose it, Google shares your name, email address and
            a Google account ID with us. We use them only to create or find your account. We do not get your
            Google password, contacts, files or any other Google data.
          </li>
          <li>
            <strong>Things you add:</strong> optional mobile number, profile photo, saved addresses, bag,
            wishlist, orders and messages to the shopping assistant.
          </li>
          <li>
            <strong>Security data:</strong> for each login session we keep your IP address and browser name,
            to detect stolen sessions and to rate-limit login attempts.
          </li>
        </ul>
      </Section>

      <Section title="How we use it">
        <p>
          Only to run the store features you use: logging you in, keeping your bag and orders, showing your
          order history, and answering your questions in the assistant. We do not sell your data, show ads, or
          use tracking or analytics cookies.
        </p>
      </Section>

      <Section title="Cookies">
        <p>
          One essential cookie keeps you logged in (an httpOnly session cookie, valid for up to 7 days). There
          are no advertising or tracking cookies.
        </p>
      </Section>

      <Section title="Services we use">
        <ul className="list-disc pl-5 space-y-1">
          <li>
            <strong>MongoDB Atlas</strong> stores the data. <strong>Render</strong> and{' '}
            <strong>Vercel</strong> host the website and API.
          </li>
          <li>
            <strong>Google</strong> provides Sign in with Google, and <strong>Google Gemini</strong> powers
            the shopping assistant: messages you type to the assistant are sent to Gemini to generate replies.
          </li>
          <li>
            <strong>Razorpay</strong> (test mode) processes the checkout. Card details go directly to
            Razorpay; this site never sees or stores them.
          </li>
        </ul>
      </Section>

      <Section title="How long we keep it">
        <p>
          Assistant chats are deleted automatically 7 days after the last message, and login sessions when
          they expire. Everything else stays until you delete your account.
        </p>
      </Section>

      <Section title="Your choices">
        <p>
          You can edit your details in <strong>Profile</strong>, and delete your account at any time from{' '}
          <strong>Profile → Account</strong>. Deleting removes your profile, addresses, bag, wishlist, chats
          and sessions. Past orders are kept for record-keeping with your name, phone number and street
          address removed. You can also remove this site's access from your Google account at{' '}
          <a
            href="https://myaccount.google.com/connections"
            className="text-rose-700 underline"
            target="_blank"
            rel="noreferrer"
          >
            myaccount.google.com/connections
          </a>
          .
        </p>
      </Section>

      <Section title="Contact">
        <p>
          Questions about this policy: open an issue on the project&apos;s{' '}
          <a
            href="https://github.com/anujranadshala-dev/myntra-e-commerce/issues"
            className="text-rose-700 underline"
            target="_blank"
            rel="noreferrer"
          >
            GitHub repository
          </a>
          .
        </p>
      </Section>

      <Link to="/" className="inline-block text-xs font-bold text-rose-700 hover:underline">
        ← Back to the store
      </Link>
    </article>
  </main>
);
