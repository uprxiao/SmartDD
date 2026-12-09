// Compile-time only; never import/run real qualification fixture.
import type {QualificationFixtureContext} from './dev115-qualification-fixture';
import type {A005SharedHost,A005Options} from './dev115-a005-single-document';
export function typeExactSource(h:QualificationFixtureContext):A005SharedHost{return h;}
export type ExpectedOptions=A005Options;
