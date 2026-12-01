-- Run only in disposable PostgreSQL after installing scoring candidate.
BEGIN;
DO $$
BEGIN
  IF public.employee_evaluation_score_v3('staff-v3','ENG','{"tech_competence":1,"fieldwork":1,"documentation":1,"team_client":1,"initiative":1,"attendance":1,"compliance":1,"teamwork":1,"communication":1,"problem_solving":1}'::jsonb,true) IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'catalog boundary failed: ENG'; END IF;
  IF public.employee_evaluation_score_v3('staff-v3','ENG','{"tech_competence":5,"fieldwork":5,"documentation":5,"team_client":5,"initiative":5,"attendance":5,"compliance":5,"teamwork":5,"communication":5,"problem_solving":5}'::jsonb,true) IS DISTINCT FROM 5 THEN RAISE EXCEPTION 'catalog boundary failed: ENG'; END IF;
  IF public.employee_evaluation_score_v3('staff-v3','FIN','{"accuracy":1,"timeliness":1,"documentation":1,"coordination":1,"ethics":1,"attendance":1,"compliance":1,"teamwork":1,"communication":1,"problem_solving":1}'::jsonb,true) IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'catalog boundary failed: FIN'; END IF;
  IF public.employee_evaluation_score_v3('staff-v3','FIN','{"accuracy":5,"timeliness":5,"documentation":5,"coordination":5,"ethics":5,"attendance":5,"compliance":5,"teamwork":5,"communication":5,"problem_solving":5}'::jsonb,true) IS DISTINCT FROM 5 THEN RAISE EXCEPTION 'catalog boundary failed: FIN'; END IF;
  IF public.employee_evaluation_score_v3('staff-v3','HR','{"hr_compliance":1,"support":1,"documentation":1,"organization":1,"confidentiality":1,"attendance":1,"compliance":1,"teamwork":1,"communication":1,"problem_solving":1}'::jsonb,true) IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'catalog boundary failed: HR'; END IF;
  IF public.employee_evaluation_score_v3('staff-v3','HR','{"hr_compliance":5,"support":5,"documentation":5,"organization":5,"confidentiality":5,"attendance":5,"compliance":5,"teamwork":5,"communication":5,"problem_solving":5}'::jsonb,true) IS DISTINCT FROM 5 THEN RAISE EXCEPTION 'catalog boundary failed: HR'; END IF;
  IF public.employee_evaluation_score_v3('staff-v3','ML','{"procurement":1,"inventory":1,"delivery":1,"coordination":1,"ethics":1,"attendance":1,"compliance":1,"teamwork":1,"communication":1,"problem_solving":1}'::jsonb,true) IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'catalog boundary failed: ML'; END IF;
  IF public.employee_evaluation_score_v3('staff-v3','ML','{"procurement":5,"inventory":5,"delivery":5,"coordination":5,"ethics":5,"attendance":5,"compliance":5,"teamwork":5,"communication":5,"problem_solving":5}'::jsonb,true) IS DISTINCT FROM 5 THEN RAISE EXCEPTION 'catalog boundary failed: ML'; END IF;
  IF public.employee_evaluation_score_v3('staff-v3','SALES','{"performance":1,"technical":1,"proposals":1,"customer":1,"market":1,"attendance":1,"compliance":1,"teamwork":1,"communication":1,"problem_solving":1}'::jsonb,true) IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'catalog boundary failed: SALES'; END IF;
  IF public.employee_evaluation_score_v3('staff-v3','SALES','{"performance":5,"technical":5,"proposals":5,"customer":5,"market":5,"attendance":5,"compliance":5,"teamwork":5,"communication":5,"problem_solving":5}'::jsonb,true) IS DISTINCT FROM 5 THEN RAISE EXCEPTION 'catalog boundary failed: SALES'; END IF;
  IF public.employee_evaluation_score_v3('leadership-v3',NULL,'{"leadership":1,"delegation":1,"development":1,"planning":1,"decision_making":1,"problem_solving":1,"compliance":1,"documentation":1,"team_output":1,"client_handling":1,"collaboration":1,"communication":1,"integrity":1,"attitude":1,"initiative":1}'::jsonb,true) IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'catalog boundary failed: leadership-v3'; END IF;
  IF public.employee_evaluation_score_v3('leadership-v3',NULL,'{"leadership":5,"delegation":5,"development":5,"planning":5,"decision_making":5,"problem_solving":5,"compliance":5,"documentation":5,"team_output":5,"client_handling":5,"collaboration":5,"communication":5,"integrity":5,"attitude":5,"initiative":5}'::jsonb,true) IS DISTINCT FROM 5 THEN RAISE EXCEPTION 'catalog boundary failed: leadership-v3'; END IF;
  BEGIN
    PERFORM public.employee_evaluation_score_v3('staff-v3','ENG','{}'::jsonb,true);
    RAISE EXCEPTION 'expected invalid input rejection';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM public.employee_evaluation_score_v3('staff-v3','IT','{}'::jsonb,false);
    RAISE EXCEPTION 'expected invalid input rejection';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM public.employee_evaluation_score_v3('quick-v3',NULL,'{}'::jsonb,false);
    RAISE EXCEPTION 'expected invalid input rejection';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM public.employee_evaluation_score_v3('staff-v3','ENG','{"attendance":0}'::jsonb,false);
    RAISE EXCEPTION 'expected invalid input rejection';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM public.employee_evaluation_score_v3('staff-v3','ENG','{"attendance":6}'::jsonb,false);
    RAISE EXCEPTION 'expected invalid input rejection';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM public.employee_evaluation_score_v3('staff-v3','ENG','{"attendance":2.5}'::jsonb,false);
    RAISE EXCEPTION 'expected invalid input rejection';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM public.employee_evaluation_score_v3('staff-v3','ENG','{"attendance":"3"}'::jsonb,false);
    RAISE EXCEPTION 'expected invalid input rejection';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM public.employee_evaluation_score_v3('staff-v3','ENG','{"attendance":null}'::jsonb,false);
    RAISE EXCEPTION 'expected invalid input rejection';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM public.employee_evaluation_score_v3('staff-v3','ENG','{"unknown":3}'::jsonb,false);
    RAISE EXCEPTION 'expected invalid input rejection';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  BEGIN
    PERFORM public.employee_evaluation_score_v3('staff-v3','ENG','[]'::jsonb,false);
    RAISE EXCEPTION 'expected invalid input rejection';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
  IF public.employee_evaluation_score_v3('staff-v3','ENG','{"attendance":3,"teamwork":4}',false) IS DISTINCT FROM 3.50 THEN RAISE EXCEPTION 'draft mean failed'; END IF;
  IF public.employee_evaluation_score_v3('staff-v3','ENG','{"tech_competence":5,"fieldwork":5,"documentation":5,"team_client":5,"initiative":5,"attendance":4,"compliance":4,"teamwork":4,"communication":4,"problem_solving":4}'::jsonb,true) IS DISTINCT FROM 4.50 THEN
    RAISE EXCEPTION '10 criterion 45/10 rounding failed';
  END IF;
  IF public.employee_evaluation_score_v3('leadership-v3',NULL,'{"leadership":4,"delegation":4,"development":4,"planning":4,"decision_making":4,"problem_solving":4,"compliance":4,"documentation":3,"team_output":3,"client_handling":3,"collaboration":3,"communication":3,"integrity":3,"attitude":3,"initiative":3}'::jsonb,true) IS DISTINCT FROM 3.47 THEN
    RAISE EXCEPTION '15 criterion 52/15 rounding failed';
  END IF;
END;
$$;
ROLLBACK;
