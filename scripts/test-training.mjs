import assert from 'node:assert/strict';
import {validateCourse,publicModules,grade,validTrainingUsername} from '../lib/training/types.ts';
import {generatePassword,hashPassword,checkPassword,hashToken,makeToken,checkActivation} from '../lib/training/crypto.ts';
import {validateTutor,answerTutor} from '../lib/training/model.ts';
const course={title:'Synthetic test',modules:[{id:'lesson-1',title:'Lesson',minutes:5,firstPage:1,lastPage:2,summary:'Only act on an authorized record.',points:['Evidence must be verified.'],example:'Example only.',quiz:{question:'Verify?',options:['No','Yes'],correct:1,explanation:'Verify before reporting.'}}]};
assert(validateCourse(course));assert(!validateCourse({...course,modules:[course.modules[0],course.modules[0]]}));
assert(!('correct' in publicModules(course.modules)[0].quiz));
assert(grade(course.modules[0],1).correct);assert(!grade(course.modules[0],0).correct);assert.equal(grade(course.modules[0],-1),null);
const password=generatePassword(),hash=hashPassword(password);
assert(checkPassword(password,hash));assert(!checkPassword('wrong',hash));assert.equal(hashToken(makeToken()).length,64);
assert.equal(validateTutor({status:'answered',answer:'Verify evidence.',module:'lesson-1',evidence:'Evidence must be verified.'},course.modules).status,'answered');
assert.equal(validateTutor({status:'answered',answer:'Make up an answer.',module:'lesson-1',evidence:'Not in the course.'},course.modules).status,'needs_review');
assert.equal(validateTutor({status:'outside',answer:'Outside.',module:'',evidence:''},course.modules).status,'outside');
delete process.env.OPENAI_API_KEY;delete process.env.SPV_TRAINING_OPENAI_API_KEY;
assert.equal((await answerTutor('Unanswered','lesson-1',course.modules,[])).status,'needs_review');
assert.equal((await answerTutor('Question','lesson-1',course.modules,[{question:'Question',answer:'Approved'}])).answer,'Approved');
console.log('Training unit checks passed.');

assert(validTrainingUsername('learner@example.com'));assert(validTrainingUsername('learner'));assert(!validTrainingUsername('bad @example.com'));assert(!validTrainingUsername('bad@example'));

const t=makeToken();const record='a1:'+(Date.now()+60000)+':'+hashToken(t);assert(checkActivation(t,record));assert(!checkActivation(makeToken(),record));assert(!checkActivation(t,record,Date.now()+60001));assert(!checkPassword(t,record));
