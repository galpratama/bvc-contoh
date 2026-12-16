-- Insert kategori
INSERT INTO categories (name, slug, description) VALUES
  ('Tutorial', 'tutorial', 'Step-by-step guides and how-tos'),
  ('Opinion', 'opinion', 'Thoughts and perspectives on tech'),
  ('Review', 'review', 'Product and tool reviews'),
  ('Career', 'career', 'Career advice for developers');

-- Insert 3 artikel contoh
INSERT INTO articles (title, slug, excerpt, content, category, tags, published, published_at) VALUES
  (
    'Getting Started with React',
    'getting-started-react',
    'A practical guide for beginners who want to learn React.',
    '# Getting Started with React

React is still one of the most popular frontend libraries...

## Prerequisites
Before we begin, make sure you have...

## Setting Up Your First Project
Let''s create our first React app...

## Understanding Components
Components are the building blocks...

## Conclusion
Now you have the basics to start building!',
    'Tutorial',
    ARRAY['react', 'javascript', 'frontend', 'beginner'],
    true,
    NOW() - INTERVAL '2 days'
  ),
  (
    'Why I Write Specs Before Code',
    'specs-before-code',
    'Ten minutes of writing saves me hours of rework with AI tools.',
    '# Why I Write Specs Before Code

I used to open the editor and start typing right away...

## What Goes Into a Spec
Goal, features, what I will not build...

## How AI Tools Use It
A short spec keeps the agent on track...

## Final Verdict
Write the spec first. Every time.',
    'Opinion',
    ARRAY['tools', 'productivity', 'ai', 'workflow'],
    true,
    NOW() - INTERVAL '5 days'
  ),
  (
    'Building a Career in Tech Without a CS Degree',
    'tech-career-no-cs-degree',
    'How I broke into tech and you can too.',
    '# Breaking Into Tech

You don''t need a computer science degree...

## My Journey
I started from zero...

## Resources That Helped
Here are the resources I used...

## Tips for Success
Key advice for aspiring developers...',
    'Career',
    ARRAY['career', 'self-taught', 'advice', 'beginner'],
    true,
    NOW() - INTERVAL '7 days'
  );
