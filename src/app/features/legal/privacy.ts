import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { injectLegalInfo } from './legal-info';

/**
 * The privacy notice. It describes what the system really does (see docs/SECURITY.md and docs/DATABASE.md): change this text whenever one of those
 * changes, and change `LEGAL_TERMS_VERSION` with it.
 */
@Component({
  selector: 'app-privacy',
  imports: [RouterLink],
  template: `
    <section class="container-page py-10 sm:py-14">
      <article class="mx-auto w-full max-w-3xl space-y-8 text-slate-800">
        <header>
          <h1 class="text-3xl font-bold tracking-tight text-slate-900">Privacy notice</h1>
          @if (legal().termsVersion) {
            <p class="mt-2 text-sm text-slate-600">Version {{ legal().termsVersion }}</p>
          }
          <p class="mt-4">
            This notice says what {{ legal().operatorName }} (“we”) keeps about you when you use
            this marketplace, why, who can see it, how long it stays, and what you can do about it.
            It goes with the
            <a
              routerLink="/terms"
              class="font-medium text-brand-700 underline underline-offset-2 hover:text-brand-800"
              >terms of use</a
            >.
          </p>
        </header>

        <section aria-labelledby="who">
          <h2 id="who" class="mb-2 text-xl font-bold text-slate-900">Who is responsible</h2>
          <p>
            {{ legal().operatorName }} runs this marketplace and decides how your data is used.
            @if (legal().contactEmail) {
              Write to
              <a
                [href]="'mailto:' + legal().contactEmail"
                class="font-medium text-brand-700 underline underline-offset-2 hover:text-brand-800"
                >{{ legal().contactEmail }}</a
              >
              about anything in this notice.
            } @else {
              Use the contact details given where you found this site for anything in this notice.
            }
          </p>
        </section>

        <section aria-labelledby="what">
          <h2 id="what" class="mb-2 text-xl font-bold text-slate-900">What we keep, and why</h2>
          <ul class="list-disc space-y-2 pl-5">
            <li>
              <strong>Your account:</strong> your e-mail address, your name, and a one-way scramble
              of your password (we cannot read your password). We need these to let you sign in and
              to tell you apart from other members. If you give them, we also keep your mobile
              number, a short text about yourself and your province, district and town. These are
              optional.
            </li>
            <li>
              <strong>Your ads:</strong> the title, description, price, place and photos you post.
              Photos are stripped of the position, camera and date that phones write inside them
              before we store them.
            </li>
            <li>
              <strong>Your activity:</strong> the ads you save, the conversations you start and the
              messages you send, the notices we show you, and the reports you file about other ads.
              These make the marketplace work.
            </li>
            <li>
              <strong>Your sign-ins:</strong> for each time you sign in, when, and the internet
              address and browser you used. You are protected by this: it lets us end a stolen
              session, and lets us stop people who try to guess passwords. The web server also keeps
              a short log of requests (address, time, page) for security and to find faults.
            </li>
            <li>
              <strong>Two-step sign-in:</strong> if you turn it on, the secret of your authenticator
              app is stored encrypted, and your recovery codes only as scrambled values.
            </li>
            <li>
              <strong>Your agreement:</strong> the time you accepted the terms and which version.
            </li>
            <li>
              <strong>What administrators do:</strong> when an administrator changes something
              (approves or removes an ad, suspends an account, decides a report) we record who did
              it, what, and when. These records are not edited.
            </li>
          </ul>
          <p class="mt-3">
            We do not sell your data, show advertising, or use tools that follow you across other
            sites.
          </p>
        </section>

        <section aria-labelledby="cookies">
          <h2 id="cookies" class="mb-2 text-xl font-bold text-slate-900">Cookies</h2>
          <p>
            We set one cookie, <code>refresh_token</code>. It keeps you signed in, is hidden from
            scripts on the page, is only sent to our sign-in address and lasts up to 14 days. It is
            strictly necessary for being signed in, so we do not ask for a choice. We use no
            analytics or advertising cookies.
          </p>
        </section>

        <section aria-labelledby="who-sees">
          <h2 id="who-sees" class="mb-2 text-xl font-bold text-slate-900">Who can see it</h2>
          <ul class="list-disc space-y-2 pl-5">
            <li>
              <strong>Everyone</strong> can see your name, the ads you have posted and are live, and
              the date you joined. Your mobile number is shown only if you chose to show it on your
              profile.
            </li>
            <li>
              <strong>The other person</strong> in a conversation can see the messages and your
              name.
            </li>
            <li>
              <strong>Administrators</strong> can see your account details, your ads and reports so
              that they can keep the marketplace safe and help you. They have no screen for reading
              conversations.
            </li>
            <li>
              <strong>Companies that run the service for us</strong> (the computer that hosts the
              site and the service that sends our e-mails) handle data only to do that work.
            </li>
            <li><strong>Authorities</strong> when the law requires it.</li>
          </ul>
          <p class="mt-3">
            Messages are not end-to-end encrypted. They could be read by the people who operate the
            server; we do that only to look into a report of abuse, or when the law requires it.
          </p>
        </section>

        <section aria-labelledby="how-long">
          <h2 id="how-long" class="mb-2 text-xl font-bold text-slate-900">How long we keep it</h2>
          <ul class="list-disc space-y-2 pl-5">
            <li>Your account and ads stay until you delete your account.</li>
            <li>
              A sign-in session ends after 14 days without use, and old ones are removed every
              night.
            </li>
            <li>Notices you have read are removed after 90 days.</li>
            <li>
              Copies of the database made for recovery are replaced over time; what you delete
              disappears from them as they are.
            </li>
          </ul>
        </section>

        <section aria-labelledby="rights">
          <h2 id="rights" class="mb-2 text-xl font-bold text-slate-900">Your choices</h2>
          <ul class="list-disc space-y-2 pl-5">
            <li>
              <strong>See and take a copy:</strong>
              <a
                routerLink="/profile/data"
                class="font-medium text-brand-700 underline underline-offset-2 hover:text-brand-800"
                >Your account → Your data</a
              >
              gives you a file with everything we hold about your account.
            </li>
            <li>
              <strong>Correct it:</strong> change your name, number, text and place on
              <a
                routerLink="/profile"
                class="font-medium text-brand-700 underline underline-offset-2 hover:text-brand-800"
                >Your account → Your details</a
              >.
            </li>
            <li>
              <strong>Delete it:</strong> on the same page you can delete your account. Your name,
              number, e-mail address, sessions, saved ads and notices are removed; your ads are
              taken down and their photos and descriptions deleted; the e-mail address is free to
              use again.
            </li>
            <li>
              <strong>What stays after you delete:</strong> the messages you sent (they are part of
              another person's conversation, shown as from a deleted member), the titles of your ads
              (the same conversations refer to them), reports you filed, and the records of what
              administrators did.
            </li>
            <li>
              <strong>Ask or complain:</strong> write to us at the address above. You may also
              complain to the authority that protects personal data where you live.
            </li>
          </ul>
        </section>

        <section aria-labelledby="security">
          <h2 id="security" class="mb-2 text-xl font-bold text-slate-900">How we protect it</h2>
          <p>
            Passwords are stored only as one-way scrambled values. Connections to the site are
            encrypted. Sessions are short and can be ended on every device. You can turn on two-step
            sign-in with an authenticator app, and administrators must. Repeated wrong passwords
            lock an account for a while. No system is perfectly safe: if something that affects you
            goes wrong, we will tell you.
          </p>
        </section>

        <section aria-labelledby="young">
          <h2 id="young" class="mb-2 text-xl font-bold text-slate-900">Age</h2>
          <p>This marketplace is for people aged 18 or over.</p>
        </section>

        <section aria-labelledby="changes">
          <h2 id="changes" class="mb-2 text-xl font-bold text-slate-900">Changes</h2>
          <p>
            When this notice changes in a way that matters to you, we will say so on the site. The
            version at the top says which one applies.
          </p>
        </section>
      </article>
    </section>
  `,
})
export class Privacy {
  protected readonly legal = injectLegalInfo();
}
