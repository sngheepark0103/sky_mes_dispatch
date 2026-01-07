// input 태그 자동완성 기능해제
$(document).ready(function () {
	$("#searchForm input").attr("autocomplete", "off");
});

// 2021.05.10 김성낙 외부영역 클릭 시 팝업 닫기
// $(document).mouseup(function (e){
// 	if(e.target.className !="bg"){return false} //내가 클릭한 요소(target)를 기준으로 상위요소에 .share-pop이 없으면 (갯수가 0이라면)
// 	$(".layer").stop().fadeOut(500);
// });

// 2021.05.14 김성낙 날짜 유효성 검사
function checkValidDate(value) {
	var result = true;
	try {
		var date = value.split("-");
		var y = parseInt(date[0], 10),
			m = parseInt(date[1], 10),
			d = parseInt(date[2], 10);

		var dateRegex = /^(?=\d)(?:(?:31(?!.(?:0?[2469]|11))|(?:30|29)(?!.0?2)|29(?=.0?2.(?:(?:(?:1[6-9]|[2-9]\d)?(?:0[48]|[2468][048]|[13579][26])|(?:(?:16|[2468][048]|[3579][26])00)))(?:\x20|$))|(?:2[0-8]|1\d|0?[1-9]))([-.\/])(?:1[012]|0?[1-9])\1(?:1[6-9]|[2-9]\d)?\d\d(?:(?=\x20\d)\x20|$))?(((0?[1-9]|1[012])(:[0-5]\d){0,2}(\x20[AP]M))|([01]\d|2[0-3])(:[0-5]\d){1,2})?$/;
		result = dateRegex.test(d+'-'+m+'-'+y);
	} catch (err) {
		result = false;
	}
	return result;
}


// 레이어 창 띄우는 소스
function layer_open( el ){
     var temp = $('#' + el);
     var bg = temp.prev().hasClass('bg');    // dimmed 레이어를 감지하기 위한 boolean 변수

     if(bg)          $('.layer').fadeIn();   // 'bg' 클래스가 존재하면 레이어가 나타나고 배경은 dimmed 된다.
     else          temp.fadeIn();
    
     // 화면의 중앙에 레이어를 띄운다.
     /*if (temp.outerHeight() < $(document).height() ) temp.css('margin-top', '-'+temp.outerHeight()/2+'px');
     else temp.css('top', '0px');
     if (temp.outerWidth() < $(document).width() ) temp.css('margin-left', '-'+temp.outerWidth()/2+'px');
     else temp.css('left', '0px');
     */
     // temp.css({
     //     top: "calc(100% - 75%)",
     //     left: "calc(100% - 88%)"
     // })
    
     temp.find('a.cbtn').click(function(e){
          if(bg)               $('.layer').fadeOut(); // 'bg' 클래스가 존재하면 레이어를 사라지게 한다.
          else               temp.fadeOut();
          e.preventDefault();
     });
    
     $('#_cancel').click( function(e){  // 배경을 클릭하면 레이어를 사라지게 하는 이벤트 핸들러
          $('.layer').fadeOut();
          e.preventDefault();
     });
    
     $('#_close').click( function(e){  // 배경을 클릭하면 레이어를 사라지게 하는 이벤트 핸들러
         $('.layer').fadeOut();
         e.preventDefault();
    });
};

//라인선택시 선택(라디오버튼)
//									라인번호, 메뉴별 클래스명(sales, production, inventory, basics, ... )
function listCheck( strCheckId, strTrClass ) {
	var check = $("#list_select"+strCheckId).prop("checked");
	
	$("."+strTrClass).removeClass("active");
	
	if(!check){
		$("#list_select"+strCheckId).prop("checked", true);
		$("#list_tr"+strCheckId).addClass("active");
	}else{
		$("#list_select"+strCheckId).prop("checked", false);
		$("#list_tr"+strCheckId).removeClass("active");
	}
}

//라인선택시 선택(체크박스)
//									라인번호, 메뉴별 클래스명(sales, production, inventory, basics, ... )
function listChecks( strCheckId, strTrClass ) {
	var check = $("#list_select"+strCheckId).prop("checked");
	
	if(!check){
		$("#list_select"+strCheckId).prop("checked", true);
		$("#list_tr"+strCheckId).addClass("active");
	}else{
		$("#list_select"+strCheckId).prop("checked", false);
		$("#list_tr"+strCheckId).removeClass("active");
	}
	
	var allCnt = $("input[name=list_select]").length;
	var checkCnt = $("input[name=list_select]:checked").length;
	
	if( allCnt == checkCnt ){
		$("#list_all").prop("checked", true);
	}else{
		$("#list_all").prop("checked", false);
	}
}

//리스트 전체 선택(체크박스)
function listAllCheck( ) {
	var check = $("#list_all").prop("checked");
	
	if(check){
		$("input[name=list_select]").prop("checked", true);
		$(".basic").addClass("active");
	}else{
		$("input[name=list_select]").prop("checked", false);
		$(".basic").removeClass("active");
	}
}

/*
	전체 체크박스 선택 처리
	- 타겟 엘리먼트의 name을 지정하면 해당 엘리먼트에 대해서만 동작
	- 타겟 엘리먼트의 name을 지정하고, isTerminate를 true로 설정하면 타겟 엘리먼트 중 하나라도 해제하면 전체체크 엘리먼트의 체크는 해제
	- useInit이 true이면 초기값이 지정되어 있을 경우, 타겟 전체가 체크되어 있을 경우 전체 체크에 체크처리로 초기화 합니다.
 */
function initCheckAllCheckbox(checkAllElementId, targetElementName, isTerminate, useInit, callback)
{
	// 전체선택 체크박스 클릭
	$("#"+checkAllElementId).click(function () {
		$("input[type=checkbox]"+ (targetElementName ? "[name='" + targetElementName + "']" : "")).prop("checked", $("#"+checkAllElementId).prop("checked"));

		// 콜백함수 호출
		callback();
	});

	// 타겟 엘리먼트 전체가 선택되지 않았을 경우, 전체 선택 엘리먼트의 체크를 해제
	if ( targetElementName && isTerminate )
	{
		var targetElements = $("input[type=checkbox][name='" + targetElementName + "']");

		targetElements.change(function() {

			if ( targetElements.not(":checked").length > 0 )
			{
				$("#"+checkAllElementId).prop("checked",false);
			}
			else if ( targetElements.filter(":checked").length === targetElements.length )
			{
				$("#"+checkAllElementId).prop("checked",true);
			}
		});
	}

	// 초기화 처리
	if ( useInit )
	{
		var targetElements = $("input[type=checkbox][name='" + targetElementName + "']");

		if ( targetElements.filter(":checked").length === targetElements.length )
		{
			$("#"+checkAllElementId).prop("checked",true);
		}
	}
}

//라인선택시 선택(라디오버튼)
//									라인번호, 메뉴별 클래스명(sales, production, inventory, basics, ... )
function listCheck_dualLine( strCheckId, strTrClass ) {
	var check = $("#list_select"+strCheckId).prop("checked");
	$("."+strTrClass).removeClass("active");
	if(!check){
		$("#list_select"+strCheckId).prop("checked", true);
		$("#list_tr"+strCheckId).addClass("active");
		$(".list_tr"+strCheckId).addClass("active");
	}else{
		$("#list_select"+strCheckId).prop("checked", false);
		$("#list_tr"+strCheckId).removeClass("active");
		$(".list_tr"+strCheckId).removeClass("active");
	}
}

function listHoverIn(idx) {
	$(".list_tr"+idx).addClass("hover");
	$("#list_tr"+idx).addClass("hover");
}

function listHoverOut(idx) {
	$(".list_tr"+idx).removeClass("hover");
	$("#list_tr"+idx).removeClass("hover");
}

//라인선택시 선택(체크박스)
//									라인번호, 메뉴별 클래스명(sales, production, inventory, basics, ... )
function listChecks_dualLine( strCheckId, strTrClass ) {
	var check = $("#list_select"+strCheckId).prop("checked");
	
	if(!check){
		$("#list_select"+strCheckId).prop("checked", true);
		$("#list_tr"+strCheckId).addClass("active");
		$(".list_tr"+strCheckId).addClass("active");
	}else{
		$("#list_select"+strCheckId).prop("checked", false);
		$("#list_tr"+strCheckId).removeClass("active");
		$(".list_tr"+strCheckId).removeClass("active");
	}
	
	var allCnt = $("input[name=list_select]").length;
	var checkCnt = $("input[name=list_select]:checked").length;
	
	if( allCnt == checkCnt ){
		$("#list_all").prop("checked", true);
	}else{
		$("#list_all").prop("checked", false);
	}
}


//팝업창(확인)
//							*.do
function onDataLayer( url, data ) {
	$.ajax({
		url : url,
		type : 'get',
		async : false,
		cache:false,
		dataType : 'text',
		data : {
			val : data
		},
		success : function( msg ){
			$( "#dialog" ).html( msg );
			layer_open( 'layer2' );
		}
	});
}

//팝업창(확인)
//							*.do
function onDataLayer2( url, data, returnURL ) {
	$.ajax({
		url : url,
		type : 'get',
		async : false,
		cache:false,
		dataType : 'text',
		data : {
			val : data,
			returnURL : returnURL
		},
		success : function( msg ){
			$( "#dialog" ).html( msg );
			layer_open( 'layer2' );
		}
	});
}

//팝업창(입력)
//							*.do
function onLayer( url ) {
	$.ajax({
		url : url,
		type : 'get',
		async : false,
		cache:false,
		dataType : 'text',
		success : function( msg ){
			$( "#dialog" ).html( msg );
			layer_open( 'layer2' );
		}
	});
}

function LayerClose() {
	$(".msgPopBack").fadeOut(100);
	$('.msgPopDiv').fadeOut(100);
}

//검색일 셋팅
function setDate(val){
	if(val == "01"){
		var today = new Date();

		var month = today.getMonth()+1;
		var day = today.getDate();
		var year = today.getFullYear();
		
		if(month<10) month = "0" + month;
		if(day<10) day = "0" + day;
		
		document.searchForm.selecter1.value = year + '-' + month + '-' + day;
		document.searchForm.selecter2.value = year + '-' + month + '-' + day;

	}else if(val == "07"){
		var today = new Date();

		var month = today.getMonth()+1;
		var day = today.getDate();
		var year = today.getFullYear();
		
		if(month<10) month = "0" + month;
		if(day<10) day = "0" + day;
		
		document.searchForm.selecter2.value = year + '-' + month + '-' + day;
		
		today.setDate(today.getDate() - 7);
		month = today.getMonth()+1;
		day = today.getDate();
		year = today.getFullYear();
		
		if(month<10) month = "0" + month;
		if(day<10) day = "0" + day;
		
		document.searchForm.selecter1.value = year + '-' + month + '-' + day;
		
	}else{
		var today = new Date();
		
		var month = today.getMonth()+1;
		var day = today.getDate();
		var year = today.getFullYear();
		
		if(month<10) month = "0" + month;
		if(day<10) day = "0" + day;
		
		document.searchForm.selecter2.value = year + '-' + month + '-' + day;
		
		today.setMonth(today.getMonth() - parseInt(val));
		month = today.getMonth()+1;
		day = today.getDate();
		year = today.getFullYear();
		
		if(month<10) month = "0" + month;
		if(day<10) day = "0" + day;
		
		document.searchForm.selecter1.value = year + '-' + month + '-' + day;
	}
}

//[] <--문자 범위 [^] <--부정 [0-9] <-- 숫자 
//[0-9] => \d , [^0-9] => \D
var rgx1 = /\D/g;  // /[^0-9]/g 와 같은 표현
var rgx2 = /(\d+)(\d{3})/;

function getNumber(obj){					          
     var num01;
     var num02;
     num01 = obj.value;
     num02 = num01.replace(rgx1,"");
     obj.value =  num02;
}


function comma(str) {
    str = String(str);
    return str.replace(/(\d)(?=(?:\d{3})+(?!\d))/g, '$1,');
}