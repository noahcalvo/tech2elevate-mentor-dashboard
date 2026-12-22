export interface LessonDeliverable {
  id: string
  description: string
  required: boolean
}

export interface Lesson {
  id: string
  title: string
  description: string
  /** What students learn, one readable line each. */
  topics: string[]
  briefTopics?: string[]
  sourceUrl: string
  /** Suggested open-ended question for a mentor conversation. */
  understandingPrompt?: string
  deliverables: LessonDeliverable[]
}

// IDs identify saved progress; changing them requires a data migration.
export const lessons: Lesson[] = [
  {
    id: 'week-1',
    title: 'Kickoff',
    description:
      'Set up the laptop and open the starter project in a live preview.',
    topics: [
      'Install Chrome to view your website',
      'Install Visual Studio Code, the editor for all your code',
      'Install the Live Preview extension in VS Code',
      'Set up GitHub Copilot by signing in with a personal GitHub account',
      'Download and extract the starter project, then open it in VS Code',
    ],
    sourceUrl: 'https://tech2elevate.com/curriculum/week_1/kickoff',
    understandingPrompt: 'What happens when you change the file and save it?',
    deliverables: [
      {
        id: 'week-1-live-preview',
        description: 'The starter project opens in a live preview.',
        required: true,
      },
    ],
  },
  {
    id: 'week-2',
    title: 'Build a Product Card with HTML',
    description:
      'A product card, the first building block of the shopping cart, with a name, image, price, and Add to Cart button.',
    topics: [
      'What HTML is and how it defines page structure',
      'How to create a basic HTML file',
      'HTML elements: <!DOCTYPE html>, <html>, <head>, <body>',
      'HTML elements: <div>, <h2>, <p>, <img>, <button>',
      'How to use class and id attributes for styling and scripting',
      'How to nest elements properly and stay organized',
    ],
    sourceUrl: 'https://tech2elevate.com/curriculum/week_2/lesson',
    understandingPrompt:
      'Which HTML element represents the button, and why is the grid container useful?',
    deliverables: [
      {
        id: 'week-2-product-card',
        description:
          'A basic HTML page displays at least one product card with a name, image, price, and Add to Cart button.',
        required: true,
      },
      {
        id: 'week-2-product-grid',
        description:
          'The product card is wrapped inside a product grid container.',
        required: true,
      },
    ],
  },
  {
    id: 'week-3',
    title: 'Style the Page and Add a Cart Section',
    description:
      'A styled product grid that looks more like an online store, plus a cart section where selected items will appear later.',
    topics: [
      'How to link a CSS file to an HTML page',
      'CSS rules: selectors such as .product-card and .product-image, and properties such as color, padding, border-radius, and font-size',
      'How to use display: flex to make a responsive product grid',
      'How to use semantic HTML to create sections of a page',
      'How to apply class names and IDs to prepare for styling and future JavaScript',
    ],
    sourceUrl: 'https://tech2elevate.com/curriculum/week_3/lesson',
    understandingPrompt:
      'How would you change the layout without changing the product content?',
    deliverables: [
      {
        id: 'week-3-styled-products',
        description:
          'A linked CSS file styles the product grid, with product cards side by side and clear spacing, fonts, and colors.',
        required: true,
      },
      {
        id: 'week-3-cart-section',
        description:
          'The page has a cart section with a heading, empty message, items area, and total area.',
        required: true,
      },
    ],
  },
  {
    id: 'week-4',
    title: 'Generate Product Cards with JavaScript',
    description:
      'A dynamic product list: JavaScript generates the product cards from a list of products instead of hand-written HTML.',
    topics: [
      'How to link a JavaScript file to your HTML',
      'How to create different types of variables',
      'How to create an object',
      'How to create a function',
      'How to write a product array using objects',
      'How to access elements on the page with document.getElementById',
      'How to use .forEach() to loop through your products',
      'How to use innerHTML to insert HTML using JavaScript',
    ],
    briefTopics: [
      'Link JavaScript to HTML',
      'Variables, objects, functions and product arrays',
      'Select DOM elements, loop with forEach, insert HTML using innerHTML',
    ],
    sourceUrl: 'https://tech2elevate.com/curriculum/week_4/lesson',
    understandingPrompt:
      'If we add a new product to the list, what happens on the page, and why?',
    deliverables: [
      {
        id: 'week-4-product-list',
        description: 'A list of products is defined in JavaScript.',
        required: true,
      },
      {
        id: 'week-4-render-products',
        description:
          'JavaScript creates and displays the product cards on the page.',
        required: true,
      },
      {
        id: 'week-4-replace-hardcoded-cards',
        description:
          'The hardcoded product cards are replaced by the ones generated by code.',
        required: true,
      },
    ],
  },
  {
    id: 'week-5',
    title: 'Make Add to Cart Work',
    description:
      'A working Add to Cart button: clicking it shows the product in the cart section.',
    topics: [
      'How to add event listeners in JavaScript',
      'How to find items in arrays using .find()',
      'How to push to an array and update the DOM',
      'How to manage simple state (cart items stored in memory)',
    ],
    sourceUrl: 'https://tech2elevate.com/curriculum/week_5/lesson',
    understandingPrompt:
      'What connects a button click to a change on the page?',
    deliverables: [
      {
        id: 'week-5-add-to-cart',
        description:
          'Clicking Add to Cart makes the selected item appear in the cart area.',
        required: true,
      },
      {
        id: 'week-5-click-event',
        description: 'Each Add to Cart button has a click event.',
        required: true,
      },
      {
        id: 'week-5-cart-array',
        description: 'Selected items are stored in a cart array.',
        required: true,
      },
    ],
  },
  {
    id: 'week-6',
    title: 'Track Quantity and Show Total Price',
    description:
      'A smarter cart that tracks quantities for repeated additions and calculates the total price.',
    topics: [
      'How to update quantities instead of adding duplicate items',
      'How to calculate a running total',
      'How to use .find() to look for items in the cart, basic math operations, and toFixed(2) for formatting dollar values',
      'How to keep the DOM in sync with the cart data',
    ],
    sourceUrl: 'https://tech2elevate.com/curriculum/week_6/lesson',
    understandingPrompt:
      'How would you calculate the total when a product is added twice?',
    deliverables: [
      {
        id: 'week-6-quantity',
        description: 'Adding the same item again increases its quantity.',
        required: true,
      },
      {
        id: 'week-6-total',
        description: 'The cart displays a total price that updates.',
        required: true,
      },
    ],
  },
  {
    id: 'week-7',
    title: 'Remove Items from the Cart',
    description:
      'A Remove button next to each cart item that decreases the quantity or removes the item completely.',
    topics: [
      'How to add event listeners to dynamically generated buttons',
      'How to use .findIndex() to locate items in an array',
      'How to use .splice() to remove items',
      'How to conditionally update quantity or remove items based on logic',
    ],
    sourceUrl: 'https://tech2elevate.com/curriculum/week_7/lesson',
    understandingPrompt:
      'When you click Remove, how does your code know which item to change, and when does the item disappear completely?',
    deliverables: [
      {
        id: 'week-7-remove',
        description:
          'Remove decreases an item quantity, or removes the item when only one is left.',
        required: true,
      },
      {
        id: 'week-7-update-total',
        description:
          'The cart and total price update correctly after an item is removed.',
        required: true,
      },
      {
        id: 'week-7-remove-button',
        description: 'Each cart item has a Remove button.',
        required: true,
      },
    ],
  },
  {
    id: 'week-8',
    title: 'Polish and Personalize Your Cart',
    description:
      'The final version of the shopping cart: cleaned up, polished, and personalized.',
    topics: [
      'HTML structure and semantics',
      'CSS styling and layout',
      'JavaScript logic and DOM updates',
      'Event listeners and array manipulation',
      'Clean code practices: naming, indentation, clarity',
    ],
    sourceUrl: 'https://tech2elevate.com/curriculum/week_8/lesson',
    understandingPrompt:
      'Pick one change you made to your cart. What did you change in the code, and why does it work?',
    deliverables: [
      {
        id: 'week-8-working-cart',
        description:
          'The cart is fully working, with a product list generated from JavaScript, Add to Cart and Remove buttons, quantity tracking, and total price.',
        required: true,
      },
      {
        id: 'week-8-personalization',
        description:
          'The student has personalized the cart with one or more changes, such as a new product list, custom colors or fonts, extra CSS polish, or a logo or header text.',
        required: true,
      },
    ],
  },
]

export function weekNumber(lessonId: string): number | undefined {
  const index = lessons.findIndex((lesson) => lesson.id === lessonId)
  return index === -1 ? undefined : index + 1
}

/** Week 1 through the given lesson, inclusive; empty for an unknown lesson. */
export function lessonsThrough(lessonId: string): Lesson[] {
  const week = weekNumber(lessonId)
  return week === undefined ? [] : lessons.slice(0, week)
}
