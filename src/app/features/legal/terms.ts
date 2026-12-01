import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { injectLegalInfo } from './legal-info';

/** The terms of use. Change `LEGAL_TERMS_VERSION` whenever this text changes in a way that matters to members. */
@Component({
  selector: 'app-terms',
  imports: [RouterLink],
  template: `
    <section class="container-page py-10 sm:py-14">
      <article class="mx-auto w-full max-w-3xl space-y-8 text-slate-800">
        <header>
          <h1 class="text-3xl font-bold tracking-tight text-slate-900">Terms of use</h1>
          @if (legal().termsVersion) {
            <p class="mt-2 text-sm text-slate-600">Version {{ legal().termsVersion }}</p>
          }
          <p class="mt-4">
            These terms are the agreement between you and {{ legal().operatorName }} (“we”) for
            using this marketplace. By creating an account you accept them and the
            <a
              routerLink="/privacy"
              class="font-medium text-brand-700 underline underline-offset-2 hover:text-brand-800"
              >privacy notice</a
            >.
          </p>
        </header>

        <section aria-labelledby="what">
          <h2 id="what" class="mb-2 text-xl font-bold text-slate-900">What this site is</h2>
          <p>
            A place where people in Nepal post second-hand items for sale and write to each other
            about them. <strong>We are not a party to any sale.</strong> We do not take part in
            payments, delivery, returns or guarantees, and we do not check the items or the people.
            You decide whether to buy or sell, and you are responsible for the deal.
          </p>
          <p class="mt-3">
            Be careful with every deal: meet in a public place, look at the item before you pay, do
            not send money for something you have not seen, and be wary of offers that look too
            good.
          </p>
        </section>

        <section aria-labelledby="account">
          <h2 id="account" class="mb-2 text-xl font-bold text-slate-900">Your account</h2>
          <ul class="list-disc space-y-2 pl-5">
            <li>You must be at least 18 years old.</li>
            <li>
              Give true details, keep one account for yourself, and keep your password to yourself.
            </li>
            <li>
              You are responsible for what happens under your account. Tell us at once if you think
              somebody else is using it. Turning on two-step sign-in helps.
            </li>
            <li>
              You can delete your account at any time on
              <a
                routerLink="/profile/data"
                class="font-medium text-brand-700 underline underline-offset-2 hover:text-brand-800"
                >Your account → Your data</a
              >.
            </li>
          </ul>
        </section>

        <section aria-labelledby="ads">
          <h2 id="ads" class="mb-2 text-xl font-bold text-slate-900">Your ads</h2>
          <ul class="list-disc space-y-2 pl-5">
            <li>
              Post only items you own and may sell, with true descriptions, prices and photos.
            </li>
            <li>
              Do not post anything illegal or dangerous, such as weapons, drugs, stolen or
              counterfeit goods, protected wildlife, or anything that breaks the law of Nepal. Do
              not post adult material, or advertise services or jobs as items.
            </li>
            <li>
              Do not post the same ad again and again, and do not use an ad to collect money or
              personal details from people.
            </li>
            <li>
              You keep the rights to your texts and photos. You allow us to show them on the site
              for as long as the ad is up, and to store and process them to run the service.
            </li>
          </ul>
        </section>

        <section aria-labelledby="conduct">
          <h2 id="conduct" class="mb-2 text-xl font-bold text-slate-900">How to behave</h2>
          <p>
            Be respectful. Do not threaten, harass or cheat anybody, do not send unwanted messages
            in bulk, do not pretend to be somebody else, and do not try to break or overload the
            site or reach what is not yours.
          </p>
        </section>

        <section aria-labelledby="moderation">
          <h2 id="moderation" class="mb-2 text-xl font-bold text-slate-900">
            Reports and our decisions
          </h2>
          <p>
            Anybody can report an ad that looks wrong. Administrators may approve, reject or take
            down an ad, and may suspend an account, when these terms are broken or to protect
            people. We say why in the notice you receive. If you think we got it wrong, write to us
            at the address below and we will look again.
          </p>
        </section>

        <section aria-labelledby="liability">
          <h2 id="liability" class="mb-2 text-xl font-bold text-slate-900">
            What we do not promise
          </h2>
          <p>
            We run the site with care, but we give no promise that it will always work or be free of
            mistakes. We are not responsible for what members post or do, for deals between members,
            or for losses from them, except where the law says we must be. Nothing here limits what
            the law does not allow us to limit.
          </p>
        </section>

        <section aria-labelledby="ending">
          <h2 id="ending" class="mb-2 text-xl font-bold text-slate-900">Ending</h2>
          <p>
            You may stop using the site and delete your account at any time. We may suspend or close
            an account that breaks these terms or puts others at risk.
          </p>
        </section>

        <section aria-labelledby="changes">
          <h2 id="changes" class="mb-2 text-xl font-bold text-slate-900">Changes and law</h2>
          <p>
            We may change these terms. When a change matters to you we will say so on the site; the
            version at the top says which text applies. These terms follow the laws of Nepal.
          </p>
        </section>

        <section aria-labelledby="contact">
          <h2 id="contact" class="mb-2 text-xl font-bold text-slate-900">Contact</h2>
          <p>
            @if (legal().contactEmail) {
              <a
                [href]="'mailto:' + legal().contactEmail"
                class="font-medium text-brand-700 underline underline-offset-2 hover:text-brand-800"
                >{{ legal().contactEmail }}</a
              >
            } @else {
              Use the contact details given where you found this site.
            }
          </p>
        </section>
      </article>
    </section>
  `,
})
export class Terms {
  protected readonly legal = injectLegalInfo();
}
