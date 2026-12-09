import { Question } from '../types/assessment';

export { TOTAL_TIME_SECONDS, PER_QUESTION_SECONDS } from '../config/exam';

export const QUESTIONS: Question[] = [
  {
    id: 1,
    topic: "Tom Mitchell's T–E–P Framework",
    prompt:
      "A university builds a system to forecast whether incoming freshmen will graduate on time by analyzing historical high school GPA and attendance records, evaluating the system based on its percentage of accurate forecasts on new cohorts. According to Tom Mitchell's T–E–P framework, which component corresponds to the historical GPA and attendance records?",
    options: [
      { key: 'A', text: 'The Task (T) component.' },
      { key: 'B', text: 'The Experience (E) component.' },
      { key: 'C', text: 'The Performance (P) component.' },
      { key: 'D', text: 'The Inference (I) component.' },
    ],
    correctOption: 'B',
  },
  {
    id: 2,
    topic: 'Machine Learning vs. Traditional Programming Workflow',
    prompt:
      'How does the fundamental input-output workflow of Machine Learning differ from Traditional Programming?',
    options: [
      {
        key: 'A',
        text: 'Machine learning takes raw data and expected answers to output a predictive model.',
      },
      {
        key: 'B',
        text: 'Machine learning takes raw data and human-written rules to output fixed rule-based answers.',
      },
      {
        key: 'C',
        text: 'Machine learning takes a trained model and expected answers to output raw data.',
      },
      {
        key: 'D',
        text: 'Machine learning takes human-written rules and expected answers to output an algorithm.',
      },
    ],
    correctOption: 'A',
  },
  {
    id: 3,
    topic: 'Best Use Cases for Traditional Programming',
    prompt:
      'An engineering team is deciding which software problems should be solved using standard rule-based code versus machine learning models. Which scenario is best suited for Traditional Programming rather than Machine Learning?',
    options: [
      { key: 'A', text: 'Filtering unwanted spam emails automatically.' },
      { key: 'B', text: 'Recognizing faces in security camera footage.' },
      { key: 'C', text: 'Calculating monthly employee payroll and tax deductions.' },
      { key: 'D', text: 'Transcribing spoken voice commands into text.' },
    ],
    correctOption: 'C',
  },
  {
    id: 4,
    topic: 'The Training Phase',
    prompt:
      'During the lifecycle of a machine learning system, what specific inputs are combined during the Training Phase, and what is the immediate result?',
    options: [
      {
        key: 'A',
        text: 'A trained model and new input are combined to produce a prediction.',
      },
      {
        key: 'B',
        text: 'Data and an algorithm are combined to produce a trained model.',
      },
      {
        key: 'C',
        text: 'Human-written rules and raw data are combined to produce fixed answers.',
      },
      {
        key: 'D',
        text: 'Expected answers and a trained model are combined to produce an algorithm.',
      },
    ],
    correctOption: 'B',
  },
  {
    id: 5,
    topic: 'Unsupervised Grouping',
    prompt:
      'A retail analyst has a database of unlabeled store receipts containing item quantities and shopping frequencies, and wants the system to automatically discover distinct types of shoppers without predefined categories. Which primary ML task type applies here?',
    options: [
      { key: 'A', text: 'Classification.' },
      { key: 'B', text: 'Regression.' },
      { key: 'C', text: 'Clustering.' },
      { key: 'D', text: 'Anomaly detection.' },
    ],
    correctOption: 'C',
  },
  {
    id: 6,
    topic: 'Predicting Continuous Values',
    prompt:
      'A real estate platform builds a model using past property sales—including square footage, number of rooms, and neighborhood location—to estimate the exact dollar sale price of newly listed homes. How should this machine learning task be categorized?',
    options: [
      {
        key: 'A',
        text: 'Classification, because it assigns homes into fixed price categories.',
      },
      {
        key: 'B',
        text: 'Regression, because it predicts a continuous numerical value.',
      },
      {
        key: 'C',
        text: 'Clustering, because it groups similar homes without predefined labels.',
      },
      {
        key: 'D',
        text: 'Sequential decisions, because it determines the order of property listings.',
      },
    ],
    correctOption: 'B',
  },
  {
    id: 7,
    topic: 'Detecting Rare Events',
    prompt:
      'Which extended machine learning application is specifically designed to flag rare, unusual events such as fraudulent credit card transactions?',
    options: [
      { key: 'A', text: 'Recommendation systems.' },
      { key: 'B', text: 'Spam filtering.' },
      { key: 'C', text: 'Anomaly detection.' },
      { key: 'D', text: 'Sequential decisions.' },
    ],
    correctOption: 'C',
  },
  {
    id: 8,
    topic: 'Shifts in Real-World Trends',
    prompt:
      'A model trained two years ago to predict consumer clothing purchases suddenly begins making inaccurate forecasts after a major shift in fashion trends and online shopping habits. Which core limitation of machine learning does this illustrate?',
    options: [
      { key: 'A', text: 'Biased data.' },
      { key: 'B', text: 'Noisy measurements.' },
      { key: 'C', text: 'Changing patterns.' },
      { key: 'D', text: 'Unlabeled training examples.' },
    ],
    correctOption: 'C',
  },
  {
    id: 9,
    topic: 'Imperfect Input Data',
    prompt:
      'An automated factory inspection model exhibits poor prediction accuracy because the cameras capturing product images frequently suffer from lens glare and sensor static. Which machine learning limitation is directly responsible for confusing the model?',
    options: [
      { key: 'A', text: 'Biased data.' },
      { key: 'B', text: 'Noisy measurements.' },
      { key: 'C', text: 'Changing patterns.' },
      { key: 'D', text: 'Unlabeled training receipts.' },
    ],
    correctOption: 'B',
  },
  {
    id: 10,
    topic: 'Historical Prejudice in Training Sets',
    prompt:
      'A hiring screening model systematically downranks qualified applicants from certain backgrounds because it was trained on historical company hiring records that reflected past human prejudices. Which limitation of machine learning explains this outcome?',
    options: [
      {
        key: 'A',
        text: 'Noisy measurements, because messy applicant records confuse the model.',
      },
      {
        key: 'B',
        text: 'Changing patterns, because older hiring rules no longer match modern job trends.',
      },
      {
        key: 'C',
        text: 'Biased data, because unfair training examples produce unfair predictions.',
      },
      {
        key: 'D',
        text: 'Clustering errors, because the model grouped applicants without labels.',
      },
    ],
    correctOption: 'C',
  },
];
