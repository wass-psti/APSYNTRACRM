-- Candidate only: not applied. Pure scoring helper, no table or access changes.
-- Catalog version: v3-source-catalog-2. Quick criteria remain unrecovered.
CREATE FUNCTION public.employee_evaluation_score_v3(
  p_framework text, p_department text, p_ratings jsonb, p_complete boolean
) RETURNS numeric
LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
DECLARE expected text[]; k text; rating numeric; total numeric:=0; n integer:=0;
BEGIN
  IF p_framework='staff-v3' THEN
    expected:=CASE p_department
    WHEN 'ENG' THEN ARRAY['tech_competence','fieldwork','documentation','team_client','initiative','attendance','compliance','teamwork','communication','problem_solving']::text[]
    WHEN 'FIN' THEN ARRAY['accuracy','timeliness','documentation','coordination','ethics','attendance','compliance','teamwork','communication','problem_solving']::text[]
    WHEN 'HR' THEN ARRAY['hr_compliance','support','documentation','organization','confidentiality','attendance','compliance','teamwork','communication','problem_solving']::text[]
    WHEN 'ML' THEN ARRAY['procurement','inventory','delivery','coordination','ethics','attendance','compliance','teamwork','communication','problem_solving']::text[]
    WHEN 'SALES' THEN ARRAY['performance','technical','proposals','customer','market','attendance','compliance','teamwork','communication','problem_solving']::text[]
    ELSE NULL END;
  ELSIF p_framework='leadership-v3' THEN
    expected:=ARRAY['leadership','delegation','development','planning','decision_making','problem_solving','compliance','documentation','team_output','client_handling','collaboration','communication','integrity','attitude','initiative']::text[];
  END IF;
  IF expected IS NULL OR p_complete IS NULL OR p_ratings IS NULL
     OR jsonb_typeof(p_ratings)<>'object' THEN
    RAISE EXCEPTION 'EMPLOYEE_EVAL_INVALID_FRAMEWORK_OR_RATINGS' USING ERRCODE='22023';
  END IF;
  FOR k IN SELECT jsonb_object_keys(p_ratings) LOOP
    IF NOT (k=ANY(expected)) OR jsonb_typeof(p_ratings->k)<>'number' THEN
      RAISE EXCEPTION 'EMPLOYEE_EVAL_INVALID_RATING' USING ERRCODE='22023';
    END IF;
    rating:=(p_ratings->>k)::numeric;
    IF rating NOT IN (1,2,3,4,5) THEN
      RAISE EXCEPTION 'EMPLOYEE_EVAL_INVALID_RATING' USING ERRCODE='22023';
    END IF;
    total:=total+rating; n:=n+1;
  END LOOP;
  IF p_complete AND n<>cardinality(expected) THEN
    RAISE EXCEPTION 'EMPLOYEE_EVAL_RATINGS_INCOMPLETE' USING ERRCODE='22023';
  END IF;
  RETURN CASE WHEN n=0 THEN 0 ELSE round(total/n,2) END;
END;
$$;
-- Internal helper only; no new callable application authority.
REVOKE ALL ON FUNCTION public.employee_evaluation_score_v3(text,text,jsonb,boolean) FROM PUBLIC,anon,authenticated;
