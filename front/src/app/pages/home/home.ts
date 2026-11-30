import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-home',
  imports: [RouterLink],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home {
  protected readonly features = [
    {
      title: 'Accounts in Snails',
      text: 'Open a checking or savings account in minutes, with a balance kept to the last centi-Snail.',
    },
    {
      title: 'Safe transfers',
      text: "Send Snails to anyone on the Isles. We show you the recipient's name before the money leaves.",
    },
    {
      title: 'Guarded by owls',
      text: 'Your session ends when you close the tab, and no one but you can see your accounts.',
    },
  ];
}