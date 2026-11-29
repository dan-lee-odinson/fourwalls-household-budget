// The guides, written for people running a household's money. Each body is plain HTML: headings, paragraphs, lists.

export const guides = [
  {
    slug: 'first-budget',
    title: 'Build your first budget in 20 minutes',
    minutes: 4,
    summary: 'Four steps with last month\'s bank statement beside you. No app, no categories you will never use.',
    body: `
      <p>A budget is a plan for next month's pay, made before the pay arrives. You need one bank statement, twenty minutes, and the budget planner open in another tab.</p>
      <h3>1. Write down the pay that reaches the account</h3>
      <p>Use take-home pay, after tax and pension. If it varies, use the lowest month of the last six. A plan built on a good month fails in an ordinary one.</p>
      <h3>2. List the costs that do not move</h3>
      <p>Rent or mortgage, power, water, internet, phones, insurance, childcare, loan payments. These are the same every month, so copy them from the statement. Put each one in the bills calendar on the day it leaves the account.</p>
      <h3>3. Give the moving costs a limit</h3>
      <p>Groceries, transport, eating out, clothes, fun. Add up what last month's statement says you spent on each, then set a limit you could keep to. Cut a category by a tenth, not by half: a limit you break in week two teaches you to ignore the plan.</p>
      <h3>4. Give the rest a job</h3>
      <p>Take the pay, subtract everything above, and send what is left somewhere on purpose: the emergency fund first, then debts above about 8% interest, then other goals. The planner's "Money without a job" figure should read $0.00 when you finish.</p>
      <h3>Then keep it alive</h3>
      <ul>
        <li>Log spending twice a week. It takes three minutes and keeps the figures true.</li>
        <li>When a category runs over, move money from another one the same day. The plan bends; the total does not.</li>
        <li>At month end, run the 15-minute review and adjust next month's limits to what really happened.</li>
      </ul>`,
  },
  {
    slug: 'fifty-thirty-twenty',
    title: 'The 50/30/20 split, and when to bend it',
    minutes: 3,
    summary: 'Half to needs, three tenths to wants, a fifth to savings and debt. A yardstick, not a law.',
    body: `
      <p>The 50/30/20 guide divides take-home pay three ways: 50% to needs, 30% to wants, 20% to savings and extra debt payments. On $6,480 a month that is $3,240, $1,944 and $1,296.</p>
      <h3>What counts as what</h3>
      <ul>
        <li><strong>Needs</strong> are costs you must pay to keep the household running: housing, basic groceries, power, transport to work, childcare, insurance, minimum debt payments.</li>
        <li><strong>Wants</strong> are choices: eating out, holidays, streaming, the nicer phone plan.</li>
        <li><strong>Savings and debt</strong> is money for your future selves: the emergency fund, retirement, goals, and anything paid above a debt's minimum.</li>
      </ul>
      <h3>When needs will not fit in half</h3>
      <p>With high rent or young children, needs often run to 60% or more. That is not a failure of discipline. Hold the savings share as close to 20% as you can and let wants absorb the squeeze: 60/20/20 is a sound plan. If needs pass 70%, the fix is rarely smaller coffees. Look at the two or three largest lines: housing, the car, childcare.</p>
      <h3>When to bend it the other way</h3>
      <p>Carrying card debt above 20% interest? Shrink wants toward 15% for a year and send the difference to the card. Every dollar there earns a guaranteed return no savings account matches.</p>`,
  },
  {
    slug: 'sinking-funds',
    title: 'Sinking funds for the bills that are not monthly',
    minutes: 3,
    summary: 'Car repairs, school uniforms and December are not surprises. Divide them by twelve.',
    body: `
      <p>Most budgets break on a cost that everyone knew was coming: the car service, the annual insurance renewal, birthdays, December. A sinking fund turns each of these into a small monthly line.</p>
      <h3>How to set one up</h3>
      <ol>
        <li>List the costs that arrive once or twice a year. Check twelve months of statements; you will find six to ten.</li>
        <li>Write the yearly amount beside each, then divide by twelve.</li>
        <li>Add a category for each in the budget planner, or one "Yearly costs" category for the total.</li>
        <li>Move the money to a separate savings pot on pay day, so it is not sitting in the spending account looking spare.</li>
      </ol>
      <h3>A worked example</h3>
      <ul>
        <li>Car service and tyres: $600 a year, $50 a month</li>
        <li>Gifts and December: $720 a year, $60 a month</li>
        <li>School uniforms and trips: $360 a year, $30 a month</li>
        <li>Home repairs: $480 a year, $40 a month</li>
      </ul>
      <p>That is $180 a month. When the tyres need replacing in March, the money is already there and the month's plan does not notice.</p>`,
  },
  {
    slug: 'emergency-fund',
    title: 'How big the emergency fund should be',
    minutes: 3,
    summary: 'Start with $1,000, build to three months of needs, and know what counts as an emergency.',
    body: `
      <p>An emergency fund is money that stops a bad week becoming a debt. It is measured in months of needs, not months of pay: if pay stopped, the eating out would stop too.</p>
      <h3>Three stages</h3>
      <ol>
        <li><strong>A starter of $1,000.</strong> Enough for a boiler call-out or a car repair. Build this before paying extra on any debt.</li>
        <li><strong>Three months of needs.</strong> The right size for a household with two steady incomes that rents.</li>
        <li><strong>Six months of needs.</strong> For one income, self-employment, a home you own, or anyone with a health condition that could stop work.</li>
      </ol>
      <h3>What it is for</h3>
      <p>A lost job, an urgent repair, an unexpected medical or vet bill, emergency travel. It is not for a sale, a holiday or a known yearly cost: those have sinking funds.</p>
      <h3>Where to keep it</h3>
      <p>In an instant-access savings account at a different bank from your spending account. Out of sight, but reachable the same day. Do not invest it: its job is to be there, not to grow.</p>
      <p>When you use it, pause other goals and refill it first. The savings goals page shows how many months your fund covers today.</p>`,
  },
  {
    slug: 'snowball-or-avalanche',
    title: 'Snowball or avalanche: choosing a debt order',
    minutes: 3,
    summary: 'One saves the most interest. The other is the one more people finish. How to pick.',
    body: `
      <p>Both methods work the same way. Pay the minimum on every debt, then put every spare dollar on one of them. When it clears, roll its whole payment onto the next. The only difference is which debt goes first.</p>
      <h3>Avalanche: highest interest rate first</h3>
      <p>This is the cheapest route. Money goes where interest is charged fastest, so the total interest is the lowest it can be. The first win can take a while if the highest-rate debt is also a large one.</p>
      <h3>Snowball: smallest balance first</h3>
      <p>This is the most encouraging route. The first debt disappears quickly, the number of bills drops, and the freed-up minimum makes the next payment visibly bigger. It usually costs a little more interest.</p>
      <h3>How to choose</h3>
      <ul>
        <li>Open the debt payoff page and switch between the two. Look at the difference in interest and in the debt-free date.</li>
        <li>If the difference is under a few hundred dollars, choose snowball. Finishing matters more than the last dollar.</li>
        <li>If one debt is above 20% interest, attack it first whichever method you call it.</li>
      </ul>
      <p>Whichever you choose, the extra payment matters more than the order. Move the slider on the payoff page by $50 and watch the date move.</p>`,
  },
  {
    slug: 'month-end-review',
    title: 'The 15-minute month-end review',
    minutes: 2,
    summary: 'Seven checks on the last evening of the month. Tick them off here and the list is kept for each month.',
    body: `
      <p>A budget that is never reviewed drifts out of date in about three months. Fifteen minutes on the last evening of the month keeps it honest. Do it together if you share the money.</p>
      <p>Work down the list below. Your ticks are saved for each month, so you can see which reviews you have done.</p>`,
    checklist: [
      ['logged', 'Every transaction for the month is logged in Spending.'],
      ['bills', 'Every bill in the bills calendar is ticked as paid, or you know why it is not.'],
      ['over', 'You have looked at each category that ran over and decided: raise the limit, or change the habit.'],
      ['under', 'Money left in a category has been moved to a goal or a debt, not left to drift.'],
      ['goals', 'This month\'s amount has gone into each savings goal.'],
      ['next', 'Next month\'s one-off costs (a birthday, a renewal, a trip) are in the plan.'],
      ['zero', 'The budget planner shows $0.00 of money without a job for next month.'],
    ],
  },
];

export const glossary = [
  ['Take-home pay', 'What reaches your account after tax, pension and other deductions. Budgets are built on this, never on salary.'],
  ['Fixed cost', 'A bill that is the same every month, such as rent or a phone plan.'],
  ['Variable cost', 'Spending that changes month to month, such as groceries and fuel. These are the lines a budget can steer.'],
  ['Zero-based budget', 'A plan where pay minus every planned amount equals zero, so no money is left without a job.'],
  ['Sinking fund', 'Money set aside monthly for a known cost that arrives later, such as car repairs.'],
  ['APR', 'The yearly interest rate on a debt, including fees. A 22.9% APR charges about 1.9% of the balance each month.'],
  ['Minimum payment', 'The least a lender accepts each month. Paying only this keeps a debt alive for years.'],
];
